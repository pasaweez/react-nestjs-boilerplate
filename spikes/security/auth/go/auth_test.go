package auth

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	gjwt "github.com/golang-jwt/jwt/v5"
)

func b64(v any) string {
	var b []byte
	if s, ok := v.(string); ok {
		b = []byte(s)
	} else {
		b, _ = json.Marshal(v)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

func claims(now time.Time, o map[string]any) map[string]any {
	c := map[string]any{"sub": "u1", "iss": Iss, "aud": Aud, "iat": now.Unix(), "exp": now.Add(15 * time.Minute).Unix()}
	for k, v := range o {
		if v == nil {
			delete(c, k)
		} else {
			c[k] = v
		}
	}
	return c
}

func algNone(c map[string]any) string { return b64(map[string]any{"alg": "none", "typ": "at+jwt"}) + "." + b64(c) + "." }
func hsConf(c map[string]any, pubPEM string) string {
	h := b64(map[string]any{"alg": "HS256", "typ": "at+jwt"}) + "." + b64(c)
	m := hmac.New(sha256.New, []byte(pubPEM))
	m.Write([]byte(h))
	return h + "." + base64.RawURLEncoding.EncodeToString(m.Sum(nil))
}

func backends(t *testing.T) (JWT, JWT, *rsa.PrivateKey, string) {
	k, _ := rsa.GenerateKey(rand.Reader, 2048)
	der, _ := x509.MarshalPKIXPublicKey(&k.PublicKey)
	pemStr := string(pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der}))
	return GolangJWT{k, &k.PublicKey}, JWX{k, &k.PublicKey}, k, pemStr
}

func TestBackends(t *testing.T) {
	g, x, key, pemStr := backends(t)
	for _, j := range []JWT{g, x} {
		j := j
		t.Run(j.Name(), func(t *testing.T) {
			now := time.Now()
			tok, err := j.Sign("u1", "fam", now)
			if err != nil {
				t.Fatal(err)
			}
			if c, err := j.Verify(tok, now.Add(15*time.Minute-time.Second)); err != nil || c.UserID != "u1" || c.Sid != "fam" {
				t.Fatalf("valid: %v %v", c, err)
			}
			if _, err := j.Verify(tok, now.Add(15*time.Minute+time.Second)); err == nil {
				t.Fatal("expired must fail")
			}
			res := map[string]string{}
			attack := map[string]string{"alg=none": algNone(claims(now, nil)), "HS256 signed with RSA public key PEM": hsConf(claims(now, nil), pemStr)}
			// other-key, wrong aud/iss, missing aud, wrong typ, tampered
			sign := func(c map[string]any, k *rsa.PrivateKey, typ string) string {
				tk := gjwt.NewWithClaims(gjwt.SigningMethodRS256, gjwt.MapClaims(c))
				tk.Header["typ"] = typ
				s, _ := tk.SignedString(k)
				return s
			}
			other, _ := rsa.GenerateKey(rand.Reader, 2048)
			attack["wrong aud"] = sign(claims(now, map[string]any{"aud": "other-api"}), key, "at+jwt")
			attack["wrong iss"] = sign(claims(now, map[string]any{"iss": "https://evil.test"}), key, "at+jwt")
			attack["missing aud"] = sign(claims(now, map[string]any{"aud": nil}), key, "at+jwt")
			attack["signed by another RSA key"] = sign(claims(now, nil), other, "at+jwt")
			attack["typ=JWT"] = sign(claims(now, nil), key, "JWT")
			attack["missing exp"] = sign(claims(now, map[string]any{"exp": nil}), key, "at+jwt")
			parts := strings.Split(sign(claims(now, nil), key, "at+jwt"), ".")
			attack["payload tampered"] = parts[0] + "." + b64(claims(now, map[string]any{"sub": "admin"})) + "." + parts[2]
			for name, tk := range attack {
				_, err := j.Verify(tk, now)
				if err == nil {
					t.Errorf("%s ACCEPTED", name)
					res[name] = "ACCEPTED"
				} else {
					m := err.Error()
					if len(m) > 90 {
						m = m[:90]
					}
					res[name] = m
				}
			}
			out, _ := json.Marshal(res)
			fmt.Printf("RESULT %s %s\n", j.Name(), out)
		})
	}
}

// negative control: golang-jwt keyfunc that returns the public key PEM bytes for HS256 and has no WithValidMethods
func TestNegativeControl(t *testing.T) {
	_, _, _, pemStr := backends(t)
	now := time.Now()
	tok := hsConf(claims(now, nil), pemStr)
	_, err := gjwt.NewParser().Parse(tok, func(tk *gjwt.Token) (any, error) { return []byte(pemStr), nil })
	fmt.Printf("RESULT negative-control golang-jwt no WithValidMethods + keyfunc returning PEM bytes: accepted=%v\n", err == nil)
	if err != nil {
		t.Fatalf("control should be exploitable: %v", err)
	}
	// and the library default with an RSA key object and no WithValidMethods
	k, _ := rsa.GenerateKey(rand.Reader, 2048)
	_, err = gjwt.NewParser().Parse(tok, func(tk *gjwt.Token) (any, error) { return &k.PublicKey, nil })
	fmt.Printf("RESULT golang-jwt no WithValidMethods, keyfunc returns *rsa.PublicKey, HS256 token: accepted=%v err=%v\n", err == nil, err)
	{
		kk, _ := rsa.GenerateKey(rand.Reader, 2048)
		mk := gjwt.NewWithClaims(gjwt.SigningMethodRS256, gjwt.MapClaims(claims(now, map[string]any{"exp": nil})))
		st, _ := mk.SignedString(kk)
		_, e2 := gjwt.NewParser(gjwt.WithValidMethods([]string{"RS256"}), gjwt.WithIssuer(Iss), gjwt.WithAudience(Aud)).Parse(st, func(*gjwt.Token) (any, error) { return &kk.PublicKey, nil })
		fmt.Printf("RESULT golang-jwt default (no WithExpirationRequired), token without exp: accepted=%v\n", e2 == nil)
	}
	_, err = gjwt.NewParser().Parse(algNone(claims(now, nil)), func(tk *gjwt.Token) (any, error) { return &k.PublicKey, nil })
	fmt.Printf("RESULT golang-jwt no WithValidMethods, alg=none token: accepted=%v err=%v\n", err == nil, err)
}

func TestRefreshFlow(t *testing.T) {
	g, x, _, _ := backends(t)
	for _, j := range []JWT{g, x} {
		j := j
		t.Run(j.Name(), func(t *testing.T) {
			ctx := context.Background()
			s, err := NewService(t.TempDir()+"/a.db", j)
			if err != nil {
				t.Fatal(err)
			}
			now := time.Now()
			a1, r1, _ := s.Login(ctx, "u1", now)
			_, r2, err := s.Refresh(ctx, r1, now)
			if err != nil {
				t.Fatal(err)
			}
			_, r3, err := s.Refresh(ctx, r2, now)
			if err != nil {
				t.Fatal(err)
			}
			if _, _, err := s.Refresh(ctx, r1, now); !errors.Is(err, ErrReuse) {
				t.Fatalf("reuse: %v", err)
			}
			if _, _, err := s.Refresh(ctx, r3, now); !errors.Is(err, ErrRevoked) {
				t.Fatalf("newest token must be revoked: %v", err)
			}
			if _, err := s.Authenticate(a1, now); err != nil {
				t.Fatal("access token of revoked family stays valid until exp (measured limit)")
			}
			// logout
			la, lr, _ := s.Login(ctx, "u2", now)
			s.Logout(ctx, lr, now)
			if _, _, err := s.Refresh(ctx, lr, now); !errors.Is(err, ErrRevoked) {
				t.Fatalf("logout: %v", err)
			}
			if _, err := s.Authenticate(la, now); err != nil {
				t.Fatal("access after logout is valid until exp")
			}
			if _, _, err := s.Refresh(ctx, "nope", now); !errors.Is(err, ErrUnknown) {
				t.Fatal("unknown")
			}
			_, er, _ := s.Login(ctx, "u3", now.Add(-31*24*time.Hour))
			if _, _, err := s.Refresh(ctx, er, now); !errors.Is(err, ErrRevoked) {
				t.Fatal("expired refresh")
			}
			// 16 goroutines, same token, real concurrent SQLite writers: exactly one wins
			ca, cr, _ := s.Login(ctx, "u9", now)
			cc, _ := s.Authenticate(ca, now)
			var wg sync.WaitGroup
			var mu sync.Mutex
			ok, reuse, other := 0, 0, 0
			for i := 0; i < 16; i++ {
				wg.Add(1)
				go func() {
					defer wg.Done()
					_, _, err := s.Refresh(ctx, cr, now)
					mu.Lock()
					defer mu.Unlock()
					switch {
					case err == nil:
						ok++
					case errors.Is(err, ErrReuse) || errors.Is(err, ErrRevoked):
						reuse++
					default:
						other++
					}
				}()
			}
			wg.Wait()
			var live int
			s.DB.QueryRow("SELECT COUNT(*) FROM refresh_tokens WHERE family_id=? AND revoked_at IS NULL", cc.Sid).Scan(&live)
			fmt.Printf("RESULT %s concurrent-refresh attempts=16 succeeded=%d reuse_or_revoked=%d other_errors=%d live_tokens_in_family_after=%d\n", j.Name(), ok, reuse, other, live)
			if live != 0 {
				t.Fatalf("revoked family holds %d live tokens", live)
			}
			if ok != 1 || other != 0 {
				t.Fatalf("ok=%d other=%d", ok, other)
			}
		})
	}
}

// one validator, two entry points
func TestSharedValidator(t *testing.T) {
	g, _, _, _ := backends(t)
	s, _ := NewService(t.TempDir()+"/a.db", g)
	now := time.Now()
	a, _, _ := s.Login(context.Background(), "u1", now)
	mw := func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			c, err := s.Authenticate(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer "), time.Now())
			if err != nil {
				w.Header().Set("content-type", "application/json")
				w.WriteHeader(401)
				w.Write([]byte(`{"error":"unauthorized"}`))
				return
			}
			r.Header.Set("X-User", c.UserID)
			next.ServeHTTP(w, r)
		})
	}
	srv := httptest.NewServer(mw(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("secret " + r.Header.Get("X-User"))) })))
	defer srv.Close()
	do := func(auth string) (int, string) {
		req, _ := http.NewRequest("GET", srv.URL, nil)
		if auth != "" {
			req.Header.Set("Authorization", auth)
		}
		r, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer r.Body.Close()
		b := make([]byte, 100)
		n, _ := r.Body.Read(b)
		return r.StatusCode, string(b[:n])
	}
	if c, b := do(""); c != 401 || b != `{"error":"unauthorized"}` {
		t.Fatal(c, b)
	}
	if c, _ := do("Bearer " + algNone(claims(now, nil))); c != 401 {
		t.Fatal(c)
	}
	if c, _ := do("Bearer " + a); c != 200 {
		t.Fatal(c)
	}
	handshake := func(token string) error { _, err := s.Authenticate(token, time.Now()); return err }
	if handshake(a) != nil || handshake("") == nil || handshake(algNone(claims(now, nil))) == nil {
		t.Fatal("handshake")
	}
}
