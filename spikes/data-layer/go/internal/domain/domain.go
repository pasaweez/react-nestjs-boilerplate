// Package domain holds the entities and the repository interfaces. Services depend only on this package.
package domain

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"time"
)

type User struct {
	ID        string
	Email     string
	CreatedAt time.Time
}

type WatchArea struct {
	ID           string
	UserID       string
	Name         string
	Lat, Lon     float64
	RadiusKm     float64
	MinMagnitude float64
}

type Quake struct {
	ID       string
	Mag      float64
	Place    string
	Time     time.Time
	Lat, Lon float64
}

type Alert struct {
	ID, AreaID, QuakeID string
	SentAt              time.Time
}

var ErrDuplicateEmail = errors.New("duplicate email")

type UserRepo interface {
	Create(ctx context.Context, email, id string) (User, error) // id "" = generate; returns ErrDuplicateEmail
	GetByID(ctx context.Context, id string) (*User, error)
}
type AreaRepo interface {
	Create(ctx context.Context, a WatchArea) (WatchArea, error) // a.ID "" = generate
	ListByUser(ctx context.Context, userID string, limit int) ([]WatchArea, error)
}
type QuakeRepo interface {
	Insert(ctx context.Context, q Quake) error
	Upsert(ctx context.Context, q Quake) error
	ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]Quake, error) // newest first
}

type AlertRepo interface {
	Create(ctx context.Context, a Alert) (Alert, error) // a.ID "" = generate
	ListByArea(ctx context.Context, areaID string) ([]Alert, error)
}

type Repos struct {
	Users  UserRepo
	Areas  AreaRepo
	Quakes QuakeRepo
	Alerts AlertRepo
}

// Layer is what a service gets. Tx runs fn with repos bound to one transaction (use the ctx fn receives).
type Layer struct {
	Repos
	Tx    func(ctx context.Context, fn func(ctx context.Context, r Repos) error) error
	Close func() error
}

type OpenOpts struct{ Pool int }

type Candidate struct {
	Name     string
	Supports []string
	Setup    func(ctx context.Context, db string) error
	Open     func(ctx context.Context, db string, o OpenOpts) (*Layer, error)
}

func NewID() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}
