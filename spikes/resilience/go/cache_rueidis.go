package main

import (
	"context"
	"encoding/json"
	"time"

	"github.com/redis/rueidis"
)

type rueidisCache struct{ c rueidis.Client }

func newRueidisCache(addr string) (Cache, error) {
	c, err := rueidis.NewClient(rueidis.ClientOption{InitAddress: []string{addr}, DisableCache: true})
	if err != nil {
		return nil, err
	}
	return &rueidisCache{c}, nil
}

func (r *rueidisCache) Get(ctx context.Context) (*entry, error) {
	ctx, cancel := context.WithTimeout(ctx, 300*time.Millisecond)
	defer cancel()
	b, err := r.c.Do(ctx, r.c.B().Get().Key(cacheKey).Build()).AsBytes()
	if rueidis.IsRedisNil(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var e entry
	return &e, json.Unmarshal(b, &e)
}

func (r *rueidisCache) Set(ctx context.Context, e *entry) error {
	ctx, cancel := context.WithTimeout(ctx, 300*time.Millisecond)
	defer cancel()
	b, _ := json.Marshal(e)
	return r.c.Do(ctx, r.c.B().Set().Key(cacheKey).Value(string(b)).ExSeconds(3600).Build()).Error()
}
