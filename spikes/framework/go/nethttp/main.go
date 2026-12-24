package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var secret = []byte("spike-secret-spike-secret-spike-0")
var pool *pgxpool.Pool
var val = validator.New(validator.WithRequiredStructEnabled())

func init() {
	val.RegisterTagNameFunc(func(f reflect.StructField) string { return strings.Split(f.Tag.Get("json"), ",")[0] })
}

type areaIn struct {
	Name         *string  `json:"name" validate:"required,min=1,max=80"`
	Lat          *float64 `json:"lat" validate:"required,gte=-90,lte=90"`
	Lon          *float64 `json:"lon" validate:"required,gte=-180,lte=180"`
	RadiusKm     *float64 `json:"radiusKm" validate:"required,gte=1,lte=500"`
	MinMagnitude *float64 `json:"minMagnitude" validate:"required,gte=0,lte=10"`
}
type loginIn struct {
	Email    *string `json:"email" validate:"required"`
	Password *string `json:"password" validate:"required"`
}
type fieldErr struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}
func bad(w http.ResponseWriter, errs []fieldErr) { writeJSON(w, 400, map[string]any{"errors": errs}) }

// decode parses the body and validates; returns false after writing a 400.
func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	if err := json.NewDecoder(r.Body).Decode(dst); err != nil {
		var ute *json.UnmarshalTypeError
		if errors.As(err, &ute) {
			bad(w, []fieldErr{{ute.Field, "invalid type"}})
		} else {
			bad(w, []fieldErr{{"", "invalid JSON"}})
		}
		return false
	}
	if err := val.Struct(dst); err != nil {
		var ve validator.ValidationErrors
		errors.As(err, &ve)
		out := make([]fieldErr, 0, len(ve))
		for _, e := range ve {
			out = append(out, fieldErr{e.Field(), e.Tag()})
		}
		bad(w, out)
		return false
	}
	return true
}

// fixed-window limiter, 20 per 10 s per IP
type window struct {
	start time.Time
	n     int
}

var (
	mu   sync.Mutex
	wins = map[string]*window{}
)

func limited(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if os.Getenv("RATE_LIMIT") != "off" {
			ip, _, _ := net.SplitHostPort(r.RemoteAddr)
			now := time.Now()
			mu.Lock()
			wd := wins[ip]
			if wd == nil || now.Sub(wd.start) >= 10*time.Second {
				wd = &window{start: now}
				wins[ip] = wd
			}
			wd.n++
			over := wd.n > 20
			retry := int((10*time.Second - now.Sub(wd.start)).Seconds()) + 1
			mu.Unlock()
			if over {
				w.Header().Set("Retry-After", strconv.Itoa(retry))
				writeJSON(w, 429, map[string]string{"error": "rate_limited"})
				return
			}
		}
		next(w, r)
	}
}

func authed(next func(http.ResponseWriter, *http.Request, int)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		h := r.Header.Get("Authorization")
		if !strings.HasPrefix(h, "Bearer ") {
			writeJSON(w, 401, map[string]string{"error": "unauthorized"})
			return
		}
		tok, err := jwt.Parse(h[7:], func(*jwt.Token) (any, error) { return secret, nil }, jwt.WithValidMethods([]string{"HS256"}))
		if err != nil {
			writeJSON(w, 401, map[string]string{"error": "unauthorized"})
			return
		}
		sub, _ := tok.Claims.GetSubject()
		uid, _ := strconv.Atoi(sub)
		next(w, r, uid)
	}
}

func recoverer(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if recover() != nil {
				writeJSON(w, 500, map[string]string{"error": "internal"})
			}
		}()
		next.ServeHTTP(w, r)
	})
}

type area struct {
	ID           int     `json:"id"`
	Name         string  `json:"name"`
	Lat          float64 `json:"lat"`
	Lon          float64 `json:"lon"`
	RadiusKm     float64 `json:"radiusKm"`
	MinMagnitude float64 `json:"minMagnitude"`
}
type quake struct {
	ID    string    `json:"id"`
	Mag   float64   `json:"mag"`
	Place string    `json:"place"`
	Time  time.Time `json:"time"`
	Lat   float64   `json:"lat"`
	Lon   float64   `json:"lon"`
}

func main() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://postgres:spike@127.0.0.1:55433/spike"
	}
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		log.Fatal(err)
	}
	cfg.MaxConns = 10
	pool, err = pgxpool.NewWithConfig(context.Background(), cfg)
	if err != nil {
		log.Fatal(err)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, map[string]string{"status": "ok"}) })
	mux.HandleFunc("GET /public/quakes", limited(func(w http.ResponseWriter, r *http.Request) {
		minMag, _ := strconv.ParseFloat(r.URL.Query().Get("minMag"), 64)
		rows, err := pool.Query(r.Context(), "SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50", minMag)
		if err != nil {
			panic(err)
		}
		defer rows.Close()
		out := make([]quake, 0, 50)
		for rows.Next() {
			var q quake
			if err := rows.Scan(&q.ID, &q.Mag, &q.Place, &q.Time, &q.Lat, &q.Lon); err != nil {
				panic(err)
			}
			out = append(out, q)
		}
		writeJSON(w, 200, out)
	}))
	mux.HandleFunc("POST /auth/login", func(w http.ResponseWriter, r *http.Request) {
		var in loginIn
		if !decode(w, r, &in) {
			return
		}
		if *in.Email != "demo@example.com" || *in.Password != "password123" {
			writeJSON(w, 401, map[string]string{"error": "unauthorized"})
			return
		}
		s, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": "1", "iat": time.Now().Unix(), "exp": time.Now().Add(15 * time.Minute).Unix()}).SignedString(secret)
		writeJSON(w, 200, map[string]string{"accessToken": s})
	})
	mux.HandleFunc("GET /me/areas", authed(func(w http.ResponseWriter, r *http.Request, uid int) {
		rows, err := pool.Query(r.Context(), "SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50", uid)
		if err != nil {
			panic(err)
		}
		defer rows.Close()
		out := make([]area, 0, 50)
		for rows.Next() {
			var a area
			if err := rows.Scan(&a.ID, &a.Name, &a.Lat, &a.Lon, &a.RadiusKm, &a.MinMagnitude); err != nil {
				panic(err)
			}
			out = append(out, a)
		}
		writeJSON(w, 200, out)
	}))
	mux.HandleFunc("POST /me/areas", authed(func(w http.ResponseWriter, r *http.Request, uid int) {
		var in areaIn
		if !decode(w, r, &in) {
			return
		}
		a := area{Name: *in.Name, Lat: *in.Lat, Lon: *in.Lon, RadiusKm: *in.RadiusKm, MinMagnitude: *in.MinMagnitude}
		if err := pool.QueryRow(r.Context(), "INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", uid, a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude).Scan(&a.ID); err != nil {
			panic(err)
		}
		writeJSON(w, 201, a)
	}))
	mux.HandleFunc("GET /boom", func(http.ResponseWriter, *http.Request) { panic("boom") })
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 404, map[string]string{"error": "not_found"})
	})

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, recoverer(mux)))
}
