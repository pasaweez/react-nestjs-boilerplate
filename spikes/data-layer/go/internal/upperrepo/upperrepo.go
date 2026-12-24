// Package upperrepo: upper/db v4 repositories. ONE set of structs and ONE set of repositories for SQLite and
// MongoDB. The `_id` column name is used on SQLite too, so the same db.Cond works on both adapters.
package upperrepo

import (
	"context"
	"errors"
	"strings"
	"time"

	"dlgo/internal/domain"

	"github.com/upper/db/v4"
	"go.mongodb.org/mongo-driver/v2/mongo"
)

type userRow struct {
	ID        string    `db:"_id" bson:"_id"`
	Email     string    `db:"email" bson:"email"`
	CreatedAt time.Time `db:"created_at" bson:"created_at"`
}
type areaRow struct {
	ID           string  `db:"_id" bson:"_id"`
	UserID       string  `db:"user_id" bson:"user_id"`
	Name         string  `db:"name" bson:"name"`
	Lat          float64 `db:"lat" bson:"lat"`
	Lon          float64 `db:"lon" bson:"lon"`
	RadiusKm     float64 `db:"radius_km" bson:"radius_km"`
	MinMagnitude float64 `db:"min_magnitude" bson:"min_magnitude"`
}
type quakeRow struct {
	ID    string    `db:"_id" bson:"_id"`
	Mag   float64   `db:"mag" bson:"mag"`
	Place string    `db:"place" bson:"place"`
	Time  time.Time `db:"time" bson:"time"`
	Lat   float64   `db:"lat" bson:"lat"`
	Lon   float64   `db:"lon" bson:"lon"`
}
type alertRow struct {
	ID      string    `db:"_id" bson:"_id"`
	AreaID  string    `db:"area_id" bson:"area_id"`
	QuakeID string    `db:"quake_id" bson:"quake_id"`
	SentAt  time.Time `db:"sent_at" bson:"sent_at"`
}

func isDup(err error) bool {
	return err != nil && (mongo.IsDuplicateKeyError(err) || strings.Contains(err.Error(), "UNIQUE constraint failed"))
}
func idOr(s string) string {
	if s == "" {
		return domain.NewID()
	}
	return s
}

func repos(s db.Session) domain.Repos {
	return domain.Repos{Users: users{s}, Areas: areas{s}, Quakes: quakes{s}, Alerts: alerts{s}}
}

type users struct{ s db.Session }

func (r users) Create(ctx context.Context, email, id string) (domain.User, error) {
	row := userRow{idOr(id), email, time.Now().UTC().Truncate(time.Millisecond)}
	if _, err := r.s.Collection("users").Insert(row); err != nil {
		if isDup(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: row.ID, Email: email, CreatedAt: row.CreatedAt}, nil
}
func (r users) GetByID(ctx context.Context, id string) (*domain.User, error) {
	var row userRow
	if err := r.s.Collection("users").Find(db.Cond{"_id": id}).One(&row); err != nil {
		if errors.Is(err, db.ErrNoMoreRows) {
			return nil, nil
		}
		return nil, err
	}
	return &domain.User{ID: row.ID, Email: row.Email, CreatedAt: row.CreatedAt}, nil
}

type areas struct{ s db.Session }

func (r areas) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	a.ID = idOr(a.ID)
	_, err := r.s.Collection("watch_areas").Insert(areaRow{a.ID, a.UserID, a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude})
	return a, err
}
func (r areas) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	var rows []areaRow
	if err := r.s.Collection("watch_areas").Find(db.Cond{"user_id": userID}).Limit(limit).All(&rows); err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(rows))
	for i, x := range rows {
		out[i] = domain.WatchArea{ID: x.ID, UserID: x.UserID, Name: x.Name, Lat: x.Lat, Lon: x.Lon, RadiusKm: x.RadiusKm, MinMagnitude: x.MinMagnitude}
	}
	return out, nil
}

type alerts struct{ s db.Session }

func (r alerts) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	a.ID = idOr(a.ID)
	_, err := r.s.Collection("alerts").Insert(alertRow{a.ID, a.AreaID, a.QuakeID, a.SentAt.UTC().Truncate(time.Millisecond)})
	return a, err
}
func (r alerts) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
	var rows []alertRow
	if err := r.s.Collection("alerts").Find(db.Cond{"area_id": areaID}).All(&rows); err != nil {
		return nil, err
	}
	out := make([]domain.Alert, len(rows))
	for i, x := range rows {
		out[i] = domain.Alert{ID: x.ID, AreaID: x.AreaID, QuakeID: x.QuakeID, SentAt: x.SentAt}
	}
	return out, nil
}

type quakes struct{ s db.Session }

func qrow(q domain.Quake) quakeRow {
	return quakeRow{q.ID, q.Mag, q.Place, q.Time.UTC().Truncate(time.Millisecond), q.Lat, q.Lon}
}
func (r quakes) Insert(ctx context.Context, q domain.Quake) error {
	_, err := r.s.Collection("quakes").Insert(qrow(q))
	return err
}

// No portable upsert in upper/db (ON CONFLICT is SQL-only): exists, then update or insert. Not atomic.
func (r quakes) Upsert(ctx context.Context, q domain.Quake) error {
	col := r.s.Collection("quakes")
	res := col.Find(db.Cond{"_id": q.ID})
	ok, err := res.Exists()
	if err != nil {
		return err
	}
	if ok {
		return res.Update(qrow(q))
	}
	_, err = col.Insert(qrow(q))
	return err
}
func (r quakes) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	var rows []quakeRow
	err := r.s.Collection("quakes").Find(db.Cond{"time >=": since.UTC(), "mag >=": minMag}).OrderBy("-time").Limit(limit).All(&rows)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(rows))
	for i, x := range rows {
		out[i] = domain.Quake{ID: x.ID, Mag: x.Mag, Place: x.Place, Time: x.Time, Lat: x.Lat, Lon: x.Lon}
	}
	return out, nil
}
