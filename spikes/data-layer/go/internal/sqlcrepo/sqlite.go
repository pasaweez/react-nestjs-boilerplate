package sqlcrepo

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"dlgo/internal/domain"
	"dlgo/internal/env"
	"dlgo/internal/sqlcrepo/sqlcsqlite"

	"github.com/mattn/go-sqlite3"
)

type liteRepos struct{ q *sqlcsqlite.Queries }

func liteUnique(err error) bool {
	var e sqlite3.Error
	return errors.As(err, &e) && e.ExtendedCode == sqlite3.ErrConstraintUnique
}

func (r liteRepos) Create(ctx context.Context, email, id string) (domain.User, error) {
	if id == "" {
		id = domain.NewID()
	}
	now := time.Now().UTC().Truncate(time.Millisecond)
	if err := r.q.CreateUser(ctx, sqlcsqlite.CreateUserParams{ID: id, Email: email, CreatedAt: now.UnixMilli()}); err != nil {
		if liteUnique(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: id, Email: email, CreatedAt: now}, nil
}
func (r liteRepos) GetByID(ctx context.Context, id string) (*domain.User, error) {
	u, err := r.q.GetUser(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &domain.User{ID: u.ID, Email: u.Email, CreatedAt: time.UnixMilli(u.CreatedAt).UTC()}, nil
}

type liteAreas struct{ q *sqlcsqlite.Queries }

func (r liteAreas) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.q.CreateArea(ctx, sqlcsqlite.CreateAreaParams{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude})
}
func (r liteAreas) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	rows, err := r.q.ListAreasByUser(ctx, sqlcsqlite.ListAreasByUserParams{UserID: userID, Lim: int64(limit)})
	if err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(rows))
	for i, a := range rows {
		out[i] = domain.WatchArea{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}
	}
	return out, nil
}

type liteQuakes struct{ q *sqlcsqlite.Queries }

func (r liteQuakes) Insert(ctx context.Context, q domain.Quake) error {
	return r.q.InsertQuake(ctx, sqlcsqlite.InsertQuakeParams{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: q.Time.UnixMilli(), Lat: q.Lat, Lon: q.Lon})
}
func (r liteQuakes) Upsert(ctx context.Context, q domain.Quake) error {
	return r.q.UpsertQuake(ctx, sqlcsqlite.UpsertQuakeParams{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: q.Time.UnixMilli(), Lat: q.Lat, Lon: q.Lon})
}
func (r liteQuakes) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	rows, err := r.q.ListRecentQuakes(ctx, sqlcsqlite.ListRecentQuakesParams{Since: since.UnixMilli(), MinMag: minMag, Lim: int64(limit)})
	if err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(rows))
	for i, q := range rows {
		out[i] = domain.Quake{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: time.UnixMilli(q.Time).UTC(), Lat: q.Lat, Lon: q.Lon}
	}
	return out, nil
}

type liteAlerts struct{ q *sqlcsqlite.Queries }

func (r liteAlerts) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.q.CreateAlert(ctx, sqlcsqlite.CreateAlertParams{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: a.SentAt.UnixMilli()})
}
func (r liteAlerts) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
	rows, err := r.q.ListAlertsByArea(ctx, areaID)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Alert, len(rows))
	for i, a := range rows {
		out[i] = domain.Alert{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: time.UnixMilli(a.SentAt).UTC()}
	}
	return out, nil
}

func liteReposOf(q *sqlcsqlite.Queries) domain.Repos {
	return domain.Repos{Users: liteRepos{q}, Areas: liteAreas{q}, Quakes: liteQuakes{q}, Alerts: liteAlerts{q}}
}

func openSQLite(o domain.OpenOpts) (*domain.Layer, error) {
	db, err := sql.Open("sqlite3", env.SQLiteDSN(N))
	if err != nil {
		return nil, err
	}
	if o.Pool > 0 {
		db.SetMaxOpenConns(o.Pool)
	}
	q := sqlcsqlite.New(db)
	return &domain.Layer{
		Repos: liteReposOf(q),
		Tx: func(ctx context.Context, fn func(ctx context.Context, r domain.Repos) error) error {
			tx, err := db.BeginTx(ctx, nil)
			if err != nil {
				return err
			}
			if err := fn(ctx, liteReposOf(q.WithTx(tx))); err != nil {
				_ = tx.Rollback()
				return err
			}
			return tx.Commit()
		},
		Close: db.Close,
	}, nil
}
