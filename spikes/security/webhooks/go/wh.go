// Package wh: Standard Webhooks sender + receiver in Go. Official library and a hand-written HMAC version.
package wh

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	sw "github.com/standard-webhooks/standard-webhooks/libraries/go"
	_ "modernc.org/sqlite"
)

const ToleranceS = 300

func NewSecret() string {
	b := make([]byte, 32)
	rand.Read(b)
	return "whsec_" + base64.StdEncoding.EncodeToString(b)
}

func keyOf(secret string) []byte {
	k, _ := base64.StdEncoding.DecodeString(strings.TrimPrefix(secret, "whsec_"))
	return k
}

// ---- hand-written
func HandSign(secret, id string, ts int64, body []byte) string {
	m := hmac.New(sha256.New, keyOf(secret))
	fmt.Fprintf(m, "%s.%d.", id, ts)
	m.Write(body)
	return "v1," + base64.StdEncoding.EncodeToString(m.Sum(nil))
}

func HandVerify(secrets []string, h http.Header, body []byte, now int64) error {
	id, tss, sigs := h.Get("webhook-id"), h.Get("webhook-timestamp"), h.Get("webhook-signature")
	if id == "" || tss == "" || sigs == "" {
		return errors.New("missing headers")
	}
	ts, err := strconv.ParseInt(tss, 10, 64)
	if err != nil {
		return errors.New("bad timestamp")
	}
	if now-ts > ToleranceS {
		return errors.New("too old")
	}
	if ts > now+ToleranceS {
		return errors.New("too new")
	}
	for _, s := range secrets {
		exp := []byte(HandSign(s, id, ts, body))
		for _, g := range strings.Split(sigs, " ") {
			if hmac.Equal([]byte(g), exp) {
				return nil
			}
		}
	}
	return errors.New("no matching signature")
}

// ---- official. Rotation: official Sign() per secret, joined by a space (the library does not do it).
func OfficialSign(secrets []string, id string, ts int64, body []byte) (string, error) {
	var out []string
	for _, s := range secrets {
		w, err := sw.NewWebhook(s)
		if err != nil {
			return "", err
		}
		sig, err := w.Sign(id, time.Unix(ts, 0), body)
		if err != nil {
			return "", err
		}
		out = append(out, sig)
	}
	return strings.Join(out, " "), nil
}

func OfficialVerify(secrets []string, h http.Header, body []byte) error {
	var last error
	for _, s := range secrets {
		w, err := sw.NewWebhook(s)
		if err != nil {
			return err
		}
		if last = w.Verify(body, h); last == nil {
			return nil
		}
	}
	return last
}

func Sign(impl string, secrets []string, id string, ts int64, body []byte) (string, error) {
	if impl == "official" {
		return OfficialSign(secrets, id, ts, body)
	}
	var out []string
	for _, s := range secrets {
		out = append(out, HandSign(s, id, ts, body))
	}
	return strings.Join(out, " "), nil
}

func Verify(impl string, secrets []string, h http.Header, body []byte) error {
	if impl == "official" {
		return OfficialVerify(secrets, h, body)
	}
	return HandVerify(secrets, h, body, time.Now().Unix())
}

// ---- receiver
type Stats struct{ Requests, Rejected, Duplicates, Applied atomic.Int64 }

type Receiver struct {
	DB          *sql.DB
	Stats       Stats
	URL         string
	AfterCommit func(applied int64) bool // true = answer 500 after committing (simulated crash before the response)
	srv         *http.Server
	ln          net.Listener
}

func StartReceiver(dbPath string, secrets []string, impl, addr string) (*Receiver, error) {
	db, err := sql.Open("sqlite", dbPath+"?_pragma=busy_timeout(5000)&_txlock=immediate")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(8)
	if _, err = db.Exec(`CREATE TABLE IF NOT EXISTS processed(webhook_id TEXT PRIMARY KEY, at INTEGER);
		CREATE TABLE IF NOT EXISTS effects(id INTEGER PRIMARY KEY, webhook_id TEXT, body TEXT);`); err != nil {
		return nil, err
	}
	r := &Receiver{DB: db}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /hook", func(w http.ResponseWriter, req *http.Request) {
		r.Stats.Requests.Add(1)
		body, _ := io.ReadAll(req.Body)
		if err := Verify(impl, secrets, req.Header, body); err != nil {
			r.Stats.Rejected.Add(1)
			http.Error(w, err.Error(), 401)
			return
		}
		id := req.Header.Get("webhook-id")
		tx, err := db.Begin()
		if err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		if _, err = tx.Exec("INSERT INTO processed(webhook_id, at) VALUES (?,?)", id, time.Now().UnixMilli()); err == nil {
			_, err = tx.Exec("INSERT INTO effects(webhook_id, body) VALUES (?,?)", id, string(body))
		}
		if err != nil {
			tx.Rollback()
			if strings.Contains(err.Error(), "UNIQUE") {
				r.Stats.Duplicates.Add(1)
				w.WriteHeader(200) // 2xx on duplicate
				return
			}
			http.Error(w, err.Error(), 500)
			return
		}
		if err = tx.Commit(); err != nil {
			http.Error(w, err.Error(), 500)
			return
		}
		n := r.Stats.Applied.Add(1)
		if r.AfterCommit != nil && r.AfterCommit(n) {
			http.Error(w, "crash after commit", 500)
			return
		}
		w.WriteHeader(200)
	})
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return nil, err
	}
	r.ln, r.srv = ln, &http.Server{Handler: mux}
	r.URL = "http://" + ln.Addr().String() + "/hook"
	go r.srv.Serve(ln)
	return r, nil
}

func (r *Receiver) Effects() int {
	var n int
	r.DB.QueryRow("SELECT COUNT(*) FROM effects").Scan(&n)
	return n
}
func (r *Receiver) Close() { r.srv.Close() }

// ---- sender: DB outbox + worker; every attempt re-signed with a fresh timestamp, same webhook-id
type Sender struct {
	DB      *sql.DB
	Secrets []string
	Impl    string
	Backoff []time.Duration
	mu      sync.Mutex
}

func NewSender(dbPath string, secrets []string, impl string) (*Sender, error) {
	db, err := sql.Open("sqlite", dbPath+"?_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY, url TEXT, body TEXT, status TEXT DEFAULT 'pending', attempts INTEGER DEFAULT 0, next_at INTEGER);
		CREATE TABLE IF NOT EXISTS attempts(n INTEGER PRIMARY KEY AUTOINCREMENT, msg_id TEXT, ts INTEGER, code INTEGER);`)
	return &Sender{DB: db, Secrets: secrets, Impl: impl,
		Backoff: []time.Duration{50 * time.Millisecond, 100 * time.Millisecond, 200 * time.Millisecond, 400 * time.Millisecond, 800 * time.Millisecond, 1600 * time.Millisecond}}, err
}

func (s *Sender) Enqueue(id, url, body string) error {
	_, err := s.DB.Exec("INSERT INTO outbox(id,url,body,next_at) VALUES (?,?,?,0)", id, url, body)
	return err
}

type Attempt struct {
	Ts   int64
	Code int
}

func (s *Sender) Attempts(id string) []Attempt {
	rows, _ := s.DB.Query("SELECT ts,code FROM attempts WHERE msg_id=? ORDER BY n", id)
	defer rows.Close()
	var out []Attempt
	for rows.Next() {
		var a Attempt
		rows.Scan(&a.Ts, &a.Code)
		out = append(out, a)
	}
	return out
}

func (s *Sender) Drain(ctx context.Context) error {
	for ctx.Err() == nil {
		rows, err := s.DB.Query("SELECT id,url,body,attempts FROM outbox WHERE status='pending' AND next_at<=?", time.Now().UnixMilli())
		if err != nil {
			return err
		}
		type m struct {
			id, url, body string
			att           int
		}
		var due []m
		for rows.Next() {
			var x m
			rows.Scan(&x.id, &x.url, &x.body, &x.att)
			due = append(due, x)
		}
		rows.Close()
		for _, x := range due {
			s.attempt(ctx, x.id, x.url, x.body, x.att)
		}
		var n int
		s.DB.QueryRow("SELECT COUNT(*) FROM outbox WHERE status='pending'").Scan(&n)
		if n == 0 {
			return nil
		}
		time.Sleep(10 * time.Millisecond)
	}
	return ctx.Err()
}

func (s *Sender) attempt(ctx context.Context, id, url, body string, att int) {
	ts := time.Now().Unix()
	sig, _ := Sign(s.Impl, s.Secrets, id, ts, []byte(body))
	code := 0
	cctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(cctx, "POST", url, bytes.NewReader([]byte(body)))
	req.Header.Set("content-type", "application/json")
	req.Header.Set("webhook-id", id)
	req.Header.Set("webhook-timestamp", strconv.FormatInt(ts, 10))
	req.Header.Set("webhook-signature", sig)
	client := &http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	if resp, err := client.Do(req); err == nil {
		code = resp.StatusCode
		io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
	}
	s.DB.Exec("INSERT INTO attempts(msg_id,ts,code) VALUES (?,?,?)", id, ts, code)
	n := att + 1
	switch {
	case code >= 200 && code < 300:
		s.DB.Exec("UPDATE outbox SET status='delivered', attempts=? WHERE id=?", n, id)
	case code == 410 || n > len(s.Backoff):
		s.DB.Exec("UPDATE outbox SET status='dead', attempts=? WHERE id=?", n, id)
	default:
		s.DB.Exec("UPDATE outbox SET attempts=?, next_at=? WHERE id=?", n, time.Now().Add(s.Backoff[n-1]).UnixMilli(), id)
	}
}
