// Quake Watch Socket.IO server (Go, zishang520/socket.io v3). Env: PORT, REDIS_URL, ADAPTER=none|classic|sharded|streams, PUBKEY_FILE, INSTANCE
package main

import (
	"context"
	"crypto/rsa"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"regexp"
	"strings"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/golang-jwt/jwt/v5"
	rds "github.com/redis/go-redis/v9"
	sioredis "github.com/zishang520/socket.io/adapters/redis/v3"
	"github.com/zishang520/socket.io/adapters/redis/v3/adapter"
	"github.com/zishang520/socket.io/servers/socket/v3"
	"github.com/zishang520/socket.io/v3/pkg/types"
)

const iss, aud = "https://api.quakewatch.test", "quakewatch-api"

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

var pub *rsa.PublicKey

// Same rules as the TS verifyAccess and docs/research/security.md: RS256 allow-list, iss, aud, typ, required exp and sub.
func verifyAccess(tok string) (string, error) {
	t, err := jwt.Parse(tok, func(*jwt.Token) (any, error) { return pub, nil },
		jwt.WithValidMethods([]string{"RS256"}), jwt.WithIssuer(iss), jwt.WithAudience(aud), jwt.WithExpirationRequired(), jwt.WithLeeway(0))
	if err != nil {
		return "", err
	}
	if t.Header["typ"] != "at+jwt" {
		return "", fmt.Errorf("bad typ")
	}
	sub, _ := t.Claims.GetSubject()
	if sub == "" {
		return "", fmt.Errorf("no sub")
	}
	return sub, nil
}

func nowMs() float64 { return float64(time.Now().UnixMicro()) / 1000 }

var areaRe = regexp.MustCompile(`^\d{1,9}$`)

func main() {
	port, redisURL, adp, instance := env("PORT", "3101"), env("REDIS_URL", "redis://127.0.0.1:56700"), env("ADAPTER", "classic"), env("INSTANCE", "A")
	pem, err := os.ReadFile(os.Getenv("PUBKEY_FILE"))
	if err != nil {
		panic(err)
	}
	if pub, err = jwt.ParseRSAPublicKeyFromPEM(pem); err != nil {
		panic(err)
	}

	var io *socket.Server
	var sockets atomic.Int64
	jsonOut := func(w http.ResponseWriter, code int, v any) {
		w.Header().Set("content-type", "application/json")
		w.WriteHeader(code)
		_ = json.NewEncoder(w).Encode(v)
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		jsonOut(w, 200, map[string]any{"ok": true, "pid": os.Getpid(), "instance": instance, "impl": "go", "adapter": adp, "sockets": sockets.Load()})
	})
	mux.HandleFunc("/emit", func(w http.ResponseWriter, r *http.Request) {
		var b struct {
			Room, Event string
			Payload     map[string]any
		}
		_ = json.NewDecoder(r.Body).Decode(&b)
		if b.Event == "" {
			b.Event = "quake.new"
		}
		if b.Payload == nil {
			b.Payload = map[string]any{}
		}
		if _, ok := b.Payload["ts"]; !ok {
			b.Payload["ts"] = nowMs()
		}
		b.Payload["from"] = instance
		_ = io.To(socket.Room(b.Room)).Emit(b.Event, b.Payload)
		jsonOut(w, 200, map[string]any{"ok": true})
	})
	mux.HandleFunc("/bench/start", func(w http.ResponseWriter, r *http.Request) {
		var b struct {
			Rooms      []int
			Seconds    int
			IntervalMs int
			Pad        int
		}
		b.Seconds, b.IntervalMs, b.Pad = 60, 1000, 150
		_ = json.NewDecoder(r.Body).Decode(&b)
		padStr := strings.Repeat("x", b.Pad)
		for i, room := range b.Rooms {
			go func(i, room int) {
				time.Sleep(time.Duration(i*b.IntervalMs) * time.Millisecond / time.Duration(len(b.Rooms)))
				tk := time.NewTicker(time.Duration(b.IntervalMs) * time.Millisecond)
				defer tk.Stop()
				name := socket.Room(fmt.Sprintf("area:%d", room))
				for seq := 1; seq <= b.Seconds; seq++ {
					<-tk.C
					_ = io.To(name).Emit("quake.new", map[string]any{"id": fmt.Sprintf("q%d-%d", room, seq), "area": room, "seq": seq, "ts": nowMs(), "mag": 4.5, "place": padStr})
				}
			}(i, room)
		}
		jsonOut(w, 200, map[string]any{"ok": true, "rooms": len(b.Rooms)})
	})
	httpServer := types.NewWebServer(mux)

	opts := socket.DefaultServerOptions()
	opts.SetServeClient(false)
	if os.Getenv("RECOVERY") != "" {
		csr := socket.DefaultConnectionStateRecovery()
		csr.SetMaxDisconnectionDuration(120000)
		csr.SetSkipMiddlewares(false)
		opts.SetConnectionStateRecovery(csr)
	}
	ctx := context.Background()
	if adp != "none" {
		ro, perr := rds.ParseURL(redisURL)
		if perr != nil {
			panic(perr)
		}
		rc := sioredis.NewRedisClient(ctx, rds.NewClient(ro))
		rc.On("error", func(a ...any) { fmt.Println("redis error", a) })
		switch adp {
		case "classic":
			opts.SetAdapter(&adapter.RedisAdapterBuilder{Redis: rc, Opts: adapter.DefaultRedisAdapterOptions()})
		case "sharded":
			opts.SetAdapter(&adapter.ShardedRedisAdapterBuilder{Redis: rc, Opts: adapter.DefaultShardedRedisAdapterOptions()})
		case "streams":
			opts.SetAdapter(&adapter.RedisStreamsAdapterBuilder{Redis: rc, Opts: adapter.DefaultRedisStreamsAdapterOptions()})
		}
	}
	io = socket.NewServer(httpServer, opts)

	io.Use(func(s *socket.Socket, next func(*socket.ExtendedError)) { // S3: handshake auth
		tok, _ := s.Handshake().Auth["token"].(string)
		sub, err := verifyAccess(tok)
		if err != nil {
			next(socket.NewExtendedError("unauthorized", map[string]any{"code": "UNAUTHORIZED"}))
			return
		}
		s.SetData(sub)
		next(nil)
	})
	io.On("connection", func(args ...any) {
		s := args[0].(*socket.Socket)
		sockets.Add(1)
		s.On("disconnect", func(...any) { sockets.Add(-1) })
		s.On("subscribe", func(a ...any) {
			var ack socket.Ack
			if len(a) > 0 {
				ack, _ = a[len(a)-1].(socket.Ack)
			}
			reply := func(v map[string]any) {
				if ack != nil {
					ack([]any{v}, nil)
				}
			}
			m, _ := a[0].(map[string]any)
			id := fmt.Sprint(m["areaId"])
			if f, ok := m["areaId"].(float64); ok {
				id = fmt.Sprintf("%d", int64(f))
			}
			if !areaRe.MatchString(id) {
				reply(map[string]any{"ok": false, "error": "bad_area"})
				return
			}
			s.Join(socket.Room("area:" + id))
			reply(map[string]any{"ok": true, "room": "area:" + id, "instance": instance})
		})
	})
	httpServer.Listen("127.0.0.1:"+port, nil)
	fmt.Printf("go %s :%s adapter=%s\n", instance, port, adp)
	c := make(chan os.Signal, 1)
	signal.Notify(c, syscall.SIGINT, syscall.SIGTERM)
	<-c
	// graceful: close the Socket.IO server (disconnects clients) then exit; hard stop after 5 s
	go func() { time.Sleep(5 * time.Second); os.Exit(0) }()
	io.Close(func(error) { time.Sleep(200 * time.Millisecond); os.Exit(0) })
	select {}
}
