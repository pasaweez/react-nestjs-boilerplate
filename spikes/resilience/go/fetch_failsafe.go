package main

import (
	"context"
	"errors"
	"net/http"
	"time"

	"github.com/failsafe-go/failsafe-go/circuitbreaker"
	"github.com/failsafe-go/failsafe-go/failsafehttp"
	"github.com/failsafe-go/failsafe-go/retrypolicy"
	"github.com/failsafe-go/failsafe-go/timeout"
)

func newFailsafeFetch(url string, openFor time.Duration, base http.RoundTripper) Fetch {
	failed := func(r *http.Response, err error) bool { return err != nil || r.StatusCode >= 500 }
	// failsafehttp.NewRetryPolicyBuilder also retries 429 by default. Not tested whether HandleIf adds to or replaces that, so start from the plain builder.
	retry := retrypolicy.NewBuilder[*http.Response]().HandleIf(failed).AbortOnErrors(circuitbreaker.ErrOpen).
		WithMaxRetries(3).WithBackoff(100*time.Millisecond, 2*time.Second).WithJitterFactor(0.5).ReturnLastFailure().Build()
	cb := circuitbreaker.NewBuilder[*http.Response]().HandleIf(failed).WithFailureThreshold(5).WithDelay(openFor).Build()
	to := timeout.New[*http.Response](2 * time.Second)
	client := &http.Client{Transport: failsafehttp.NewRoundTripper(base, retry, cb, to)} // retry outermost, timeout innermost
	return func(ctx context.Context) ([]byte, error) {
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
		resp, err := client.Do(req)
		switch {
		case errors.Is(err, circuitbreaker.ErrOpen):
			return nil, ErrCircuitOpen
		case errors.Is(err, timeout.ErrExceeded):
			return nil, classify(context.DeadlineExceeded)
		case err != nil:
			return nil, classify(err)
		}
		return readBody(resp, nil)
	}
}
