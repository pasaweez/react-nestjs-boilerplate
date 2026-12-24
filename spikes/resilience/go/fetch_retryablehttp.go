package main

import (
	"context"
	"errors"
	"math/rand/v2"
	"net/http"
	"sync"
	"time"

	"github.com/hashicorp/go-retryablehttp"
)

// breaker: hand-written, go-retryablehttp has none. Opens after `max` consecutive failures for `open`.
type breaker struct {
	mu       sync.Mutex
	fails    int
	openedAt time.Time
	max      int
	open     time.Duration
	probing  bool
}

func (b *breaker) allow() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.fails < b.max {
		return true
	}
	if time.Since(b.openedAt) >= b.open && !b.probing {
		b.probing = true // half-open: one probe
		return true
	}
	return false
}

func (b *breaker) record(ok bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.probing = false
	if ok {
		b.fails = 0
		return
	}
	b.fails++
	if b.fails >= b.max {
		b.openedAt = time.Now()
	}
}

type breakerTransport struct {
	next http.RoundTripper
	br   *breaker
}

func (t *breakerTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	if !t.br.allow() {
		return nil, ErrCircuitOpen
	}
	resp, err := t.next.RoundTrip(r)
	t.br.record(err == nil && resp.StatusCode < 500) // 4xx is not a breaker failure
	return resp, err
}

func newRetryablehttpFetch(url string, openFor time.Duration, base http.RoundTripper) Fetch {
	rc := retryablehttp.NewClient()
	rc.Logger = nil
	rc.RetryMax = 3
	rc.HTTPClient = &http.Client{Timeout: 2 * time.Second, Transport: &breakerTransport{next: base, br: &breaker{max: 5, open: openFor}}}
	rc.Backoff = func(min, max time.Duration, attempt int, _ *http.Response) time.Duration {
		return time.Duration(rand.Int64N(int64(100*time.Millisecond) << attempt)) // full jitter, base 100 ms
	}
	rc.CheckRetry = func(ctx context.Context, resp *http.Response, err error) (bool, error) {
		if ctx.Err() != nil || errors.Is(err, ErrCircuitOpen) {
			return false, ctx.Err()
		}
		return err != nil || resp.StatusCode >= 500, nil // default policy also retries 429; we do not
	}
	rc.ErrorHandler = retryablehttp.PassthroughErrorHandler // default hides the last status behind "giving up"
	return func(ctx context.Context) ([]byte, error) {
		req, _ := retryablehttp.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		resp, err := rc.Do(req)
		if err != nil {
			if errors.Is(err, ErrCircuitOpen) {
				return nil, err
			}
			return nil, classify(err)
		}
		return readBody(resp, nil)
	}
}
