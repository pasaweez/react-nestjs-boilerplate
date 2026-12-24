package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gin-gonic/gin/binding"
	"github.com/go-playground/validator/v10"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var secret = []byte("spike-secret-spike-secret-spike-0")
var pool *pgxpool.Pool

type areaIn struct {
	Name         *string  `json:"name" binding:"required,min=1,max=80"`
	Lat          *float64 `json:"lat" binding:"required,gte=-90,lte=90"`
	Lon          *float64 `json:"lon" binding:"required,gte=-180,lte=180"`
	RadiusKm     *float64 `json:"radiusKm" binding:"required,gte=1,lte=500"`
	MinMagnitude *float64 `json:"minMagnitude" binding:"required,gte=0,lte=10"`
}
type loginIn struct {
	Email    *string `json:"email" binding:"required"`
	Password *string `json:"password" binding:"required"`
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

// bindJSON binds and validates; on failure writes 400 and returns false.
func bindJSON(c *gin.Context, dst any) bool {
	err := c.ShouldBindJSON(dst)
	if err == nil {
		return true
	}
	var ute *json.UnmarshalTypeError
	var ve validator.ValidationErrors
	switch {
	case errors.As(err, &ute):
		c.JSON(400, gin.H{"errors": []fieldErr{{ute.Field, "invalid type"}}})
	case errors.As(err, &ve):
		out := make([]fieldErr, 0, len(ve))
		for _, e := range ve {
			out = append(out, fieldErr{e.Field(), e.Tag()})
		}
		c.JSON(400, gin.H{"errors": out})
	default:
		c.JSON(400, gin.H{"errors": []fieldErr{{"", "invalid JSON"}}})
	}
	return false
}

type window struct {
	start time.Time
	n     int
}

var (
	mu   sync.Mutex
	wins = map[string]*window{}
)

// fixed window, 20 per 10 s per IP (gin ships no rate limiter)
func rateLimit(c *gin.Context) {
	if os.Getenv("RATE_LIMIT") == "off" {
		return
	}
	ip, _, _ := net.SplitHostPort(c.Request.RemoteAddr)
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
		c.Header("Retry-After", strconv.Itoa(retry))
		c.AbortWithStatusJSON(429, gin.H{"error": "rate_limited"})
	}
}

func authMw(c *gin.Context) {
	h := c.GetHeader("Authorization")
	if !strings.HasPrefix(h, "Bearer ") {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	tok, err := jwt.Parse(h[7:], func(*jwt.Token) (any, error) { return secret, nil }, jwt.WithValidMethods([]string{"HS256"}))
	if err != nil {
		c.AbortWithStatusJSON(401, gin.H{"error": "unauthorized"})
		return
	}
	sub, _ := tok.Claims.GetSubject()
	uid, _ := strconv.Atoi(sub)
	c.Set("uid", uid)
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
	if v, ok := binding.Validator.Engine().(*validator.Validate); ok {
		v.RegisterTagNameFunc(func(f reflect.StructField) string { return strings.Split(f.Tag.Get("json"), ",")[0] })
	}

	gin.SetMode(gin.ReleaseMode)
	r := gin.New()
	r.Use(gin.CustomRecoveryWithWriter(io.Discard, func(c *gin.Context, _ any) { c.AbortWithStatusJSON(500, gin.H{"error": "internal"}) }))
	r.NoRoute(func(c *gin.Context) { c.JSON(404, gin.H{"error": "not_found"}) })

	r.GET("/health", func(c *gin.Context) { c.JSON(200, gin.H{"status": "ok"}) })
	r.GET("/public/quakes", rateLimit, func(c *gin.Context) {
		minMag, _ := strconv.ParseFloat(c.Query("minMag"), 64)
		rows, err := pool.Query(c.Request.Context(), "SELECT id, mag, place, time, lat, lon FROM quakes WHERE mag >= $1 ORDER BY time DESC LIMIT 50", minMag)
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
		c.JSON(200, out)
	})
	r.POST("/auth/login", func(c *gin.Context) {
		var in loginIn
		if !bindJSON(c, &in) {
			return
		}
		if *in.Email != "demo@example.com" || *in.Password != "password123" {
			c.JSON(401, gin.H{"error": "unauthorized"})
			return
		}
		s, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{"sub": "1", "iat": time.Now().Unix(), "exp": time.Now().Add(15 * time.Minute).Unix()}).SignedString(secret)
		c.JSON(200, gin.H{"accessToken": s})
	})
	me := r.Group("/me", authMw)
	me.GET("/areas", func(c *gin.Context) {
		rows, err := pool.Query(c.Request.Context(), "SELECT id, name, lat, lon, radius_km, min_magnitude FROM watch_areas WHERE user_id = $1 ORDER BY id LIMIT 50", c.GetInt("uid"))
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
		c.JSON(200, out)
	})
	me.POST("/areas", func(c *gin.Context) {
		var in areaIn
		if !bindJSON(c, &in) {
			return
		}
		a := area{Name: *in.Name, Lat: *in.Lat, Lon: *in.Lon, RadiusKm: *in.RadiusKm, MinMagnitude: *in.MinMagnitude}
		if err := pool.QueryRow(c.Request.Context(), "INSERT INTO watch_areas (user_id, name, lat, lon, radius_km, min_magnitude) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id", c.GetInt("uid"), a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude).Scan(&a.ID); err != nil {
			panic(err)
		}
		c.JSON(201, a)
	})
	r.GET("/boom", func(c *gin.Context) { panic("boom") })

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	log.Fatal(http.ListenAndServe("127.0.0.1:"+port, r))
}
