package main

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/redis/go-redis/v9"
)

const cacheKey = "quakes:feed"

type goRedisCache struct{ c *redis.Client }

func newGoRedisCache(addr string) Cache {
	return &goRedisCache{redis.NewClient(&redis.Options{Addr: addr, DialTimeout: 300 * time.Millisecond, ReadTimeout: 300 * time.Millisecond, WriteTimeout: 300 * time.Millisecond, MaxRetries: 0})}
}

func (g *goRedisCache) Get(ctx context.Context) (*entry, error) {
	b, err := g.c.Get(ctx, cacheKey).Bytes()
	if errors.Is(err, redis.Nil) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var e entry
	return &e, json.Unmarshal(b, &e)
}

func (g *goRedisCache) Set(ctx context.Context, e *entry) error {
	b, _ := json.Marshal(e)
	return g.c.Set(ctx, cacheKey, b, time.Hour).Err() // Redis TTL 1 h so stale data survives; freshness is the 60 s check in the service
}
