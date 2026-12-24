// Own JWT + refresh auth in Go. Two interchangeable JWT backends (golang-jwt v5, lestrrat-go jwx v3) behind one interface,
// one SQLite refresh-token store.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	gjwt "github.com/golang-jwt/jwt/v5"
	"github.com/lestrrat-go/jwx/v3/jwa"
	"github.com/lestrrat-go/jwx/v3/jws"
	jwxjwt "github.com/lestrrat-go/jwx/v3/jwt"
	_ "modernc.org/sqlite"
)

const (
	Iss       = "https://api.quakewatch.test"
	Aud       = "quakewatch-api"
	AccessTTL = 15 * time.Minute
	Refresh   = 30 * 24 * time.Hour
)

type Claims struct{ UserID, Sid string }

// JWT is the backend contract. Verify takes `now` so tests can move the clock.
type JWT interface {
	Name() string
	Sign(userID, sid string, now time.Time) (string, error)
	Verify(token string, now time.Time) (Claims, error)
}

// ---------- golang-jwt/jwt v5
type GolangJWT struct {
	Priv *rsa.PrivateKey
	Pub  *rsa.PublicKey
}

func (GolangJWT) Name() string { return "golang-jwt/jwt v5" }
func (g GolangJWT) Sign(u, sid string, now time.Time) (string, error) {
	t := gjwt.NewWithClaims(gjwt.SigningMethodRS256, gjwt.MapClaims{"sub": u, "iss": Iss, "aud": Aud, "iat": now.Unix(), "exp": now.Add(AccessTTL).Unix(), "jti": randID(), "sid": sid})
	t.Header["typ"] = "at+jwt"
	return t.SignedString(g.Priv)
}
func (g GolangJWT) Verify(tok string, now time.Time) (Claims, error) {
	p := gjwt.NewParser(gjwt.WithValidMethods([]string{"RS256"}), gjwt.WithIssuer(Iss), gjwt.WithAudience(Aud), gjwt.WithExpirationRequired(),
		gjwt.WithTimeFunc(func() time.Time { return now }), gjwt.WithLeeway(0))
	mc := gjwt.MapClaims{}
	t, err := p.ParseWithClaims(tok, mc, func(*gjwt.Token) (any, error) { return g.Pub, nil })
	if err != nil {
		return Claims{}, err
	}
	if t.Header["typ"] != "at+jwt" {
		return Claims{}, errors.New("bad typ")
	}
	sub, _ := mc["sub"].(string)
	sid, _ := mc["sid"].(string)
	return Claims{sub, sid}, nil
}

// ---------- lestrrat-go/jwx v3
type JWX struct {
	Priv *rsa.PrivateKey
	Pub  *rsa.PublicKey
}

func (JWX) Name() string { return "lestrrat-go/jwx v3" }
func (j JWX) Sign(u, sid string, now time.Time) (string, error) {
	t, err := jwxjwt.NewBuilder().Subject(u).Issuer(Iss).Audience([]string{Aud}).IssuedAt(now).Expiration(now.Add(AccessTTL)).
		JwtID(randID()).Claim("sid", sid).Build()
	if err != nil {
		return "", err
	}
	h := jws.NewHeaders()
	h.Set("typ", "at+jwt")
	b, err := jwxjwt.Sign(t, jwxjwt.WithKey(jwa.RS256(), j.Priv, jws.WithProtectedHeaders(h)))
	return string(b), err
}
func (j JWX) Verify(tok string, now time.Time) (Claims, error) {
	t, err := jwxjwt.Parse([]byte(tok), jwxjwt.WithKey(jwa.RS256(), j.Pub), jwxjwt.WithIssuer(Iss), jwxjwt.WithAudience(Aud),
		jwxjwt.WithClock(jwxjwt.ClockFunc(func() time.Time { return now })), jwxjwt.WithAcceptableSkew(0), jwxjwt.WithValidate(true), jwxjwt.WithRequiredClaim("exp"))
	if err != nil {
		return Claims{}, err
	}
	msg, err := jws.Parse([]byte(tok))
	if err != nil {
		return Claims{}, err
	}
	var typ string
	msg.Signatures()[0].ProtectedHeaders().Get("typ", &typ)
	if typ != "at+jwt" {
		return Claims{}, errors.New("bad typ")
	}
	sub, _ := t.Subject()
	var sid string
	t.Get("sid", &sid)
	return Claims{sub, sid}, nil
}

func randID() string { b := make([]byte, 16); rand.Read(b); return hex.EncodeToString(b) }

// ---------- store + service
var (
	ErrReuse   = errors.New("reuse_detected")
	ErrRevoked = errors.New("revoked_or_expired")
	ErrUnknown = errors.New("unknown_refresh_token")
)

type Service struct {
	DB  *sql.DB
	JWT JWT
}

func NewService(dbPath string, j JWT) (*Service, error) {
	db, err := sql.Open("sqlite", dbPath+"?_pragma=busy_timeout(5000)&_txlock=immediate")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(8)
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS refresh_tokens(id INTEGER PRIMARY KEY AUTOINCREMENT, family_id TEXT NOT NULL, user_id TEXT NOT NULL,
		token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, used_at INTEGER, revoked_at INTEGER);`)
	return &Service{db, j}, err
}

func hash(s string) string { h := sha256.Sum256([]byte(s)); return hex.EncodeToString(h[:]) }

func (s *Service) issue(ctx context.Context, exec interface {
	ExecContext(context.Context, string, ...any) (sql.Result, error)
}, user, family string, now time.Time) (access, refresh string, err error) {
	b := make([]byte, 32)
	rand.Read(b)
	refresh = base64.RawURLEncoding.EncodeToString(b)
	if _, err = exec.ExecContext(ctx, "INSERT INTO refresh_tokens(family_id,user_id,token_hash,expires_at) VALUES (?,?,?,?)", family, user, hash(refresh), now.Add(Refresh).Unix()); err != nil {
		return
	}
	access, err = s.JWT.Sign(user, family, now)
	return
}

func (s *Service) Login(ctx context.Context, user string, now time.Time) (string, string, error) {
	return s.issue(ctx, s.DB, user, randID(), now)
}

func (s *Service) Refresh(ctx context.Context, token string, now time.Time) (string, string, error) {
	tx, err := s.DB.BeginTx(ctx, nil)
	if err != nil {
		return "", "", err
	}
	var id int64
	var fam, user string
	var exp int64
	var revoked sql.NullInt64
	err = tx.QueryRowContext(ctx, "SELECT id,family_id,user_id,expires_at,revoked_at FROM refresh_tokens WHERE token_hash=?", hash(token)).Scan(&id, &fam, &user, &exp, &revoked)
	if err == sql.ErrNoRows {
		tx.Commit()
		return "", "", ErrUnknown
	} else if err != nil {
		tx.Rollback()
		return "", "", err
	}
	if revoked.Valid || exp <= now.Unix() {
		tx.Commit()
		return "", "", ErrRevoked
	}
	res, err := tx.ExecContext(ctx, "UPDATE refresh_tokens SET used_at=? WHERE id=? AND used_at IS NULL", now.Unix(), id)
	if err != nil {
		tx.Rollback()
		return "", "", err
	}
	if n, _ := res.RowsAffected(); n != 1 {
		tx.ExecContext(ctx, "UPDATE refresh_tokens SET revoked_at=? WHERE family_id=? AND revoked_at IS NULL", now.Unix(), fam)
		tx.Commit()
		return "", "", ErrReuse
	}
	a, r, err := s.issue(ctx, tx, user, fam, now)
	if err != nil {
		tx.Rollback()
		return "", "", err
	}
	return a, r, tx.Commit()
}

func (s *Service) Logout(ctx context.Context, token string, now time.Time) {
	s.DB.ExecContext(ctx, "UPDATE refresh_tokens SET revoked_at=? WHERE revoked_at IS NULL AND family_id=(SELECT family_id FROM refresh_tokens WHERE token_hash=?)", now.Unix(), hash(token))
}

// Authenticate is THE validator shared by the HTTP middleware and the socket handshake.
func (s *Service) Authenticate(token string, now time.Time) (Claims, error) {
	return s.JWT.Verify(strings.TrimSpace(token), now)
}
