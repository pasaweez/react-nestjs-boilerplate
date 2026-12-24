package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"os"
	"reflect"
	"strconv"
	"strings"
	"time"

	"github.com/go-playground/validator/v10"
	"github.com/gofiber/fiber/v3"
	"github.com/gofiber/fiber/v3/middleware/limiter"
	"github.com/gofiber/fiber/v3/middleware/recover"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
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

func errs(c fiber.Ctx, e []fieldErr) error { return c.Status(400).JSON(fiber.Map{"errors": e}) }

func bind(c fiber.Ctx, dst any) (error, bool) {
	err := c.Bind().Body(dst)
	if err == nil {
		return nil, true
	}
	var ute *json.UnmarshalTypeError
	var ve validator.ValidationErrors
	switch {
	case errors.As(err, &ute):
		return errs(c, []fieldErr{{ute.Field, "invalid type"}}), false
	case errors.As(err, &ve):
		out := make([]fieldErr, 0, len(ve))
		for _, e := range ve {
			out = append(out, fieldErr{e.Field(), e.Tag()})
		}
		return errs(c, out), false
	}
	return errs(c, []fieldErr{{"", "invalid JSON"}}), false
}

func authMw(c fiber.Ctx) error {
	h := c.Get("Authorization")
	if !strings.HasPrefix(h, "Bearer ") {
		return c.Status(401).JSON(fiber.Map{"error": "unauthorized"})
	}
	tok, err := jwt.Parse(h[7:], func(*jwt.Token) (any, error) { return secret, nil }, jwt.WithValidMethods([]string{"HS256"}))
	if err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "unauthorized"})
	}
	sub, _ := tok.Claims.GetSubject()
	uid, _ := strconv.Atoi(sub)
	c.Locals("uid", uid)
	return c.Next()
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

	app := fiber.New(fiber.Config{
		StructValidator: structValidator{v},
		ErrorHandler: func(c fiber.Ctx, err error) error {
			var fe *fiber.Error
			if errors.As(err, &fe) && (fe.Code == 404 || fe.Code == 405) {
				return c.Status(404).JSON(fiber.Map{"error": "not_found"})
			}
			return c.Status(500).JSON(fiber.Map{"error": "internal"})
		},
	})
	app.Use(recover.New())

	app.Get("/health", func(c fiber.Ctx) error { return c.JSON(fiber.Map{"status": "ok"}) })
	rl := limiter.New(limiter.Config{
		Max: 20, Expiration: 10 * time.Second,
		Next:         func(fiber.Ctx) bool { return os.Getenv("RATE_LIMIT") == "off" },
		LimitReached: func(c fiber.Ctx) error { return c.Status(429).JSON(fiber.Map{"error": "rate_limited"}) },
	})
	app.Get("/public/quakes", rl, func(c fiber.Ctx) error {
		minMag, _ := strconv.ParseFloat(c.Query("minMag"), 64)
		rows, err := pool.Query(c.Context(), "SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50", minMag)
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
		return c.JSON(out)
	})
	app.Post("/auth/login", func(c fiber.Ctx) error {
		var in loginIn
		if err, ok := bind(c, &in); !ok {
			return err
		}
		if *in.Email != "demo@example.com" || *in.Password != "password123" {
			return c.Status(401).JSON(fiber.Map{"error": "unauthorized"})
		}
		s, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": "1", "iat": time.Now().Unix(), "exp": time.Now().Add(15 * time.Minute).Unix()}).SignedString(secret)
		return c.JSON(fiber.Map{"accessToken": s})
	})
	me := app.Group("/me", authMw)
	me.Get("/areas", func(c fiber.Ctx) error {
		rows, err := pool.Query(c.Context(), "SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50", c.Locals("uid"))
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
		return c.JSON(out)
	})
	me.Post("/areas", func(c fiber.Ctx) error {
		var in areaIn
		if err, ok := bind(c, &in); !ok {
			return err
		}
		a := area{Name: *in.Name, Lat: *in.Lat, Lon: *in.Lon, RadiusKm: *in.RadiusKm, MinMagnitude: *in.MinMagnitude}
		if err := pool.QueryRow(c.Context(), "INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", c.Locals("uid"), a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude).Scan(&a.ID); err != nil {
			return err
		}
		return c.Status(201).JSON(a)
	})
	app.Get("/boom", func(c fiber.Ctx) error { panic("boom") })

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	log.Fatal(app.Listen("127.0.0.1:"+port, fiber.ListenConfig{DisableStartupMessage: true}))
}
