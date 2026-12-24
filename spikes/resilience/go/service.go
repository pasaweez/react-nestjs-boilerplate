package main

import (
	"context"
	"io"
	"net/http"
	"time"

	"golang.org/x/sync/singleflight"
)

type Fetch func(ctx context.Context) ([]byte, error)

type entry struct {
	FetchedAt int64   `json:"fetchedAt"`
	Quakes    []Quake `json:"quakes"`
}

type Cache interface {
	Get(ctx context.Context) (*entry, error) // nil, nil on miss
	Set(ctx context.Context, e *entry) error
}

type Service struct {
	fetch Fetch
	cache Cache
	fresh time.Duration
	useSF bool
	sf    singleflight.Group
}

// readBody turns an HTTP result into bytes or a domain error. Shared by both retry libraries.
func readBody(resp *http.Response, err error) ([]byte, error) {
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, &StatusError{resp.StatusCode}
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 10<<20))
	if err != nil {
		return nil, classify(err)
	}
	return b, nil
}

// GetRecentQuakes: cache-aside, serve stale when upstream fails. Returns quakes with mag >= minMag and the source.
func (s *Service) GetRecentQuakes(ctx context.Context, minMag float64) ([]Quake, string, error) {
	cached, _ := s.cache.Get(ctx) // a cache error is a miss, never a failure
	if cached != nil && time.Since(time.UnixMilli(cached.FetchedAt)) < s.fresh {
		return filter(cached.Quakes, minMag), "hit", nil
	}
	load := func() (any, error) {
		if c2, _ := s.cache.Get(ctx); c2 != nil && time.Since(time.UnixMilli(c2.FetchedAt)) < s.fresh {
			return c2, nil // double-checked: a wave that queued behind a finished flight reads the fresh entry
		}
		b, err := s.fetch(context.WithoutCancel(ctx))
		if err != nil {
			return nil, err
		}
		qs, err := parseFeed(b)
		if err != nil {
			return nil, err
		}
		e := &entry{time.Now().UnixMilli(), qs}
		_ = s.cache.Set(ctx, e)
		return e, nil
	}
	var v any
	var err error
	if s.useSF {
		v, err, _ = s.sf.Do("feed", load)
	} else {
		v, err = load()
	}
	if err != nil {
		if cached != nil {
			return filter(cached.Quakes, minMag), "stale", nil
		}
		return nil, "", err
	}
	return filter(v.(*entry).Quakes, minMag), "miss", nil
}

func filter(qs []Quake, minMag float64) []Quake {
	out := []Quake{}
	for _, q := range qs {
		if q.Mag >= minMag {
			out = append(out, q)
		}
	}
	return out
}
