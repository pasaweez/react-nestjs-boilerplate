package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"log/slog"
	"os"
	"reflect"
	"strconv"
	"strings"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
)

var secret = []byte("spike-secret-spike-secret-spike-0")
var pool *pgxpool.Pool

type structValidator struct{ v *validator.Validate }

func (s structValidator) Validate(i any) error { return s.v.Struct(i) }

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

func bad(c *echo.Context, errs []fieldErr) error {
	return c.JSON(400, map[string]any{"errors": errs})
}

// bind binds and validates; returns (handled error, ok).
func bind(c *echo.Context, dst any) (error, bool) {
	if err := c.Bind(dst); err != nil {
		var ute *json.UnmarshalTypeError
		if errors.As(err, &ute) {
			return bad(c, []fieldErr{{ute.Field, "invalid type"}}), false
		}
		return bad(c, []fieldErr{{"", "invalid JSON"}}), false
	}
	if err := c.Validate(dst); err != nil {
		var ve validator.ValidationErrors
		errors.As(err, &ve)
		out := make([]fieldErr, 0, len(ve))
		for _, e := range ve {
			out = append(out, fieldErr{e.Field(), e.Tag()})
		}
		return bad(c, out), false
	}
	return nil, true
}

func authMw(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		h := c.Request().Header.Get("Authorization")
		if !strings.HasPrefix(h, "Bearer ") {
			return c.JSON(401, map[string]string{"error": "unauthorized"})
		}
		tok, err := jwt.Parse(h[7:], func(*jwt.Token) (any, error) { return secret, nil }, jwt.WithValidMethods([]string{"HS256"}))
		if err != nil {
			return c.JSON(401, map[string]string{"error": "unauthorized"})
		}
		sub, _ := tok.Claims.GetSubject()
		uid, _ := strconv.Atoi(sub)
		c.Set("uid", uid)
		return next(c)
	}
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

	v := validator.New(validator.WithRequiredStructEnabled())
	v.RegisterTagNameFunc(func(f reflect.StructField) string { return strings.Split(f.Tag.Get("json"), ",")[0] })
	e := echo.New()
	e.Validator = structValidator{v}
	e.HTTPErrorHandler = func(c *echo.Context, err error) {
		var sc interface{ StatusCode() int }
		if errors.As(err, &sc) && (sc.StatusCode() == 404 || sc.StatusCode() == 405) {
			c.JSON(404, map[string]string{"error": "not_found"})
			return
		}
		c.JSON(500, map[string]string{"error": "internal"})
	}
	e.Logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	e.Use(middleware.Recover())

	e.GET("/health", func(c *echo.Context) error { return c.JSON(200, map[string]string{"status": "ok"}) })

	var rl echo.MiddlewareFunc
	if os.Getenv("RATE_LIMIT") != "off" {
		// token bucket: 2 tokens/s, burst 20 (closest built-in to "20 per 10 s")
		rl = middleware.RateLimiterWithConfig(middleware.RateLimiterConfig{
			Store: middleware.NewRateLimiterMemoryStoreWithConfig(middleware.RateLimiterMemoryStoreConfig{Rate: 2, Burst: 20, ExpiresIn: time.Minute}),
			DenyHandler: func(c *echo.Context, id string, err error) error {
				c.Response().Header().Set("Retry-After", "1")
				return c.JSON(429, map[string]string{"error": "rate_limited"})
			},
		})
	} else {
		rl = func(n echo.HandlerFunc) echo.HandlerFunc { return n }
	}
	e.GET("/public/quakes", func(c *echo.Context) error {
		minMag, _ := strconv.ParseFloat(c.QueryParam("minMag"), 64)
		rows, err := pool.Query(c.Request().Context(), "SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50", minMag)
		if err != nil {
			return err
		}
		defer rows.Close()
		out := make([]quake, 0, 50)
		for rows.Next() {
			var q quake
			if err := rows.Scan(&q.ID, &q.Mag, &q.Place, &q.Time, &q.Lat, &q.Lon); err != nil {
				return err
			}
			out = append(out, q)
		}
		return c.JSON(200, out)
	}, rl)

	e.POST("/auth/login", func(c *echo.Context) error {
		var in loginIn
		if err, ok := bind(c, &in); !ok {
			return err
		}
		if *in.Email != "demo@example.com" || *in.Password != "password123" {
			return c.JSON(401, map[string]string{"error": "unauthorized"})
		}
		s, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": "1", "iat": time.Now().Unix(), "exp": time.Now().Add(15 * time.Minute).Unix()}).SignedString(secret)
		return c.JSON(200, map[string]string{"accessToken": s})
	})

	me := e.Group("/me", authMw)
	me.GET("/areas", func(c *echo.Context) error {
		rows, err := pool.Query(c.Request().Context(), "SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50", c.Get("uid"))
		if err != nil {
			return err
		}
		defer rows.Close()
		out := make([]area, 0, 50)
		for rows.Next() {
			var a area
			if err := rows.Scan(&a.ID, &a.Name, &a.Lat, &a.Lon, &a.RadiusKm, &a.MinMagnitude); err != nil {
				return err
			}
			out = append(out, a)
		}
		return c.JSON(200, out)
	})
	me.POST("/areas", func(c *echo.Context) error {
		var in areaIn
		if err, ok := bind(c, &in); !ok {
			return err
		}
		a := area{Name: *in.Name, Lat: *in.Lat, Lon: *in.Lon, RadiusKm: *in.RadiusKm, MinMagnitude: *in.MinMagnitude}
		if err := pool.QueryRow(c.Request().Context(), "INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", c.Get("uid"), a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude).Scan(&a.ID); err != nil {
			return err
		}
		return c.JSON(201, a)
	})
	e.GET("/boom", func(c *echo.Context) error { panic("boom") })

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	log.Fatal(e.Start("127.0.0.1:" + port))
}
