package wh

import (
	"bytes"
	"context"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"sync"
	"testing"
	"time"
)

func hdr(impl string, secrets []string, id string, ts int64, body string) http.Header {
	sig, _ := Sign(impl, secrets, id, ts, []byte(body))
	h := http.Header{}
	h.Set("webhook-id", id)
	h.Set("webhook-timestamp", strconv.FormatInt(ts, 10))
	h.Set("webhook-signature", sig)
	return h
}

func post(url string, h http.Header, body string) int {
	req, _ := http.NewRequest("POST", url, bytes.NewReader([]byte(body)))
	req.Header = h
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		return -1
	}
	defer r.Body.Close()
	return r.StatusCode
}

func freePort() string {
	l, _ := net.Listen("tcp", "127.0.0.1:0")
	a := l.Addr().String()
	l.Close()
	return a
}

func eq(t *testing.T, got, want any, msg string) {
	t.Helper()
	if got != want {
		t.Fatalf("%s: got %v want %v", msg, got, want)
	}
}

func TestAll(t *testing.T) {
	for _, impl := range []string{"official", "hand"} {
		impl := impl
		t.Run(impl+"/badsig-timestamp", func(t *testing.T) {
			sec, body := NewSecret(), `{"type":"quake.alert"}`
			rx, err := StartReceiver(t.TempDir()+"/rx.db", []string{sec}, impl, "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			defer rx.Close()
			now := time.Now().Unix()
			eq(t, post(rx.URL, hdr(impl, []string{sec}, "m1", now, body), body), 200, "good")
			h := hdr(impl, []string{sec}, "m2", now, body)
			s := h.Get("webhook-signature")
			last := s[len(s)-1]
			flip := byte('A')
			if last == 'A' {
				flip = 'B'
			}
			h.Set("webhook-signature", s[:len(s)-1]+string(flip))
			eq(t, post(rx.URL, h, body), 401, "flipped sig")
			eq(t, post(rx.URL, hdr(impl, []string{NewSecret()}, "m3", now, body), body), 401, "wrong secret")
			eq(t, post(rx.URL, hdr(impl, []string{sec}, "m4", now, body), body+" "), 401, "tampered body")
			eq(t, post(rx.URL, hdr(impl, []string{sec}, "m5", now-301, body), body), 401, "now-301")
			eq(t, post(rx.URL, hdr(impl, []string{sec}, "m6", now-295, body), body), 200, "now-295")
			eq(t, post(rx.URL, hdr(impl, []string{sec}, "m7", now+301, body), body), 401, "now+301")
			eq(t, post(rx.URL, http.Header{"Webhook-Id": {"m8"}}, body), 401, "missing headers")
			eq(t, rx.Effects(), 2, "effects")
		})

		t.Run(impl+"/replay-idempotent", func(t *testing.T) {
			sec, body := NewSecret(), `{"x":1}`
			rx, _ := StartReceiver(t.TempDir()+"/rx.db", []string{sec}, impl, "127.0.0.1:0")
			defer rx.Close()
			now := time.Now().Unix()
			h := hdr(impl, []string{sec}, "dup", now, body)
			for i := 0; i < 3; i++ {
				eq(t, post(rx.URL, h, body), 200, "seq")
			}
			h2 := hdr(impl, []string{sec}, "dup2", now, body)
			var wg sync.WaitGroup
			var mu sync.Mutex
			bad := 0
			for i := 0; i < 10; i++ {
				wg.Add(1)
				go func() {
					defer wg.Done()
					if post(rx.URL, h2.Clone(), body) != 200 {
						mu.Lock()
						bad++
						mu.Unlock()
					}
				}()
			}
			wg.Wait()
			eq(t, bad, 0, "all 2xx")
			eq(t, rx.Effects(), 2, "effects")
			eq(t, rx.Stats.Duplicates.Load(), int64(11), "duplicates")
		})

		t.Run(impl+"/rotation", func(t *testing.T) {
			o, n, body := NewSecret(), NewSecret(), `{"r":1}`
			now := time.Now().Unix()
			h := hdr(impl, []string{n, o}, "rot", now, body)
			if len(splitSp(h.Get("webhook-signature"))) != 2 {
				t.Fatal("two signatures expected")
			}
			if Verify(impl, []string{n}, h, []byte(body)) != nil || Verify(impl, []string{o}, h, []byte(body)) != nil {
				t.Fatal("both secrets must verify during rotation")
			}
			h2 := hdr(impl, []string{n}, "rot2", now, body)
			if Verify(impl, []string{n, o}, h2, []byte(body)) != nil {
				t.Fatal("new-only verifies with [new,old]")
			}
			if Verify(impl, []string{o}, h2, []byte(body)) == nil {
				t.Fatal("new-only header must fail with old secret only")
			}
		})

		t.Run(impl+"/down-then-up", func(t *testing.T) {
			sec := NewSecret()
			addr := freePort()
			s, _ := NewSender(t.TempDir()+"/tx.db", []string{sec}, impl)
			s.Backoff = []time.Duration{400 * time.Millisecond, 800 * time.Millisecond, 1600 * time.Millisecond, 1600 * time.Millisecond, 1600 * time.Millisecond}
			s.Enqueue("down", "http://"+addr+"/hook", `{"type":"quake.alert"}`)
			var rx *Receiver
			var mu sync.Mutex
			go func() {
				time.Sleep(2300 * time.Millisecond)
				r, err := StartReceiver(t.TempDir()+"/rx.db", []string{sec}, impl, addr)
				if err == nil {
					mu.Lock()
					rx = r
					mu.Unlock()
				}
			}()
			t0 := time.Now()
			ctx, c := context.WithTimeout(context.Background(), 20*time.Second)
			defer c()
			if err := s.Drain(ctx); err != nil {
				t.Fatal(err)
			}
			mu.Lock()
			defer mu.Unlock()
			at := s.Attempts("down")
			if len(at) < 3 || at[len(at)-1].Code != 200 {
				t.Fatalf("attempts %v", at)
			}
			ts := map[int64]bool{}
			for _, a := range at {
				ts[a.Ts] = true
			}
			if len(ts) < 2 {
				t.Fatal("timestamps must change between attempts")
			}
			eq(t, rx.Effects(), 1, "effects")
			fmt.Printf("RESULT go-%s down-up attempts=%d delivered_ms=%d effects=1\n", impl, len(at), time.Since(t0).Milliseconds())
			rx.Close()
		})

		t.Run(impl+"/processed-then-500", func(t *testing.T) {
			sec := NewSecret()
			rx, _ := StartReceiver(t.TempDir()+"/rx.db", []string{sec}, impl, "127.0.0.1:0")
			defer rx.Close()
			rx.AfterCommit = func(n int64) bool { return n == 1 }
			s, _ := NewSender(t.TempDir()+"/tx.db", []string{sec}, impl)
			s.Backoff = []time.Duration{50 * time.Millisecond, 100 * time.Millisecond}
			s.Enqueue("m500", rx.URL, `{"a":1}`)
			ctx, c := context.WithTimeout(context.Background(), 5*time.Second)
			defer c()
			s.Drain(ctx)
			at := s.Attempts("m500")
			if len(at) != 2 || at[0].Code != 500 || at[1].Code != 200 {
				t.Fatalf("attempts %v", at)
			}
			eq(t, rx.Effects(), 1, "effects")
			eq(t, rx.Stats.Duplicates.Load(), int64(1), "dups")
		})
	}
}

func splitSp(s string) []string {
	var o []string
	cur := ""
	for _, c := range s {
		if c == ' ' {
			o = append(o, cur)
			cur = ""
		} else {
			cur += string(c)
		}
	}
	return append(o, cur)
}
