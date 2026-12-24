package main

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"strconv"
	"sync/atomic"
	"time"
)

type apiError struct {
	Code    string `json:"code"`
	Message string `json:"message"`
}

// toHTTP maps domain errors to the API contract. The only place that knows status codes.
func toHTTP(err error) (int, apiError) {
	var se *StatusError
	switch {
	case errors.Is(err, ErrTimeout):
		return 503, apiError{"UPSTREAM_TIMEOUT", err.Error()}
	case errors.Is(err, ErrBadData):
		return 502, apiError{"UPSTREAM_BAD_DATA", err.Error()}
	case errors.Is(err, ErrNetwork), errors.Is(err, ErrCircuitOpen), errors.As(err, &se):
		return 502, apiError{"UPSTREAM_ERROR", err.Error()}
	default:
		return 500, apiError{"INTERNAL", "unexpected"}
	}
}

// --- instrumentation and config (not part of the case) ---
type countingTransport struct{ n *atomic.Int64 }

func (c countingTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	c.n.Add(1)
	resp, err := http.DefaultTransport.RoundTrip(r)
	if err != nil && os.Getenv("DEBUG") != "" {
		log.Println("transport:", err)
	}
	return resp, err
}

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("content-type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func main() {
	var attempts atomic.Int64
	ct := countingTransport{&attempts}
	openFor, _ := strconv.Atoi(env("BREAKER_OPEN_MS", "30000"))
	freshMs, _ := strconv.Atoi(env("FRESH_MS", "60000"))
	url := env("UPSTREAM_URL", "http://127.0.0.1:56211/feed")
	var fetch Fetch
	switch env("HTTPLIB", "retryablehttp") {
	case "failsafe":
		fetch = newFailsafeFetch(url, time.Duration(openFor)*time.Millisecond, ct)
	default:
		fetch = newRetryablehttpFetch(url, time.Duration(openFor)*time.Millisecond, ct)
	}
	var cache Cache
	if env("CACHELIB", "goredis") == "rueidis" {
		var err error
		if cache, err = newRueidisCache(env("REDIS_ADDR", "127.0.0.1:56220")); err != nil {
			log.Fatalf("rueidis: %v", err)
		}
	} else {
		cache = newGoRedisCache(env("REDIS_ADDR", "127.0.0.1:56220"))
	}
	svc := &Service{fetch: fetch, cache: cache, fresh: time.Duration(freshMs) * time.Millisecond, useSF: env("SINGLEFLIGHT", "1") == "1"}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, map[string]bool{"ok": true}) })
	mux.HandleFunc("GET /debug/stats", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]int64{"attempts": attempts.Load()})
	})
	mux.HandleFunc("GET /quakes", func(w http.ResponseWriter, r *http.Request) {
		minMag, _ := strconv.ParseFloat(r.URL.Query().Get("minMag"), 64)
		qs, src, err := svc.GetRecentQuakes(r.Context(), minMag)
		if err != nil {
			if os.Getenv("DEBUG") != "" {
				log.Println(err)
			}
			code, body := toHTTP(err)
			writeJSON(w, code, body)
			return
		}
		w.Header().Set("x-cache", src)
		writeJSON(w, 200, map[string]any{"quakes": qs})
	})
	log.Fatal(http.ListenAndServe("127.0.0.1:"+env("PORT", "56230"), mux))
}
