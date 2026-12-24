package sqlcrepo

import (
	"context"
	"errors"
	"time"

	"dlgo/internal/domain"
	"dlgo/internal/env"
	"dlgo/internal/sqlcrepo/sqlcpg"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

type pgRepos struct{ q *sqlcpg.Queries }

func pgUnique(err error) bool {
	var e *pgconn.PgError
	return errors.As(err, &e) && e.Code == "23505"
}

func (r pgRepos) Create(ctx context.Context, email, id string) (domain.User, error) {
	if id == "" {
		id = domain.NewID()
	}
	now := time.Now().UTC().Truncate(time.Millisecond)
	if err := r.q.CreateUser(ctx, sqlcpg.CreateUserParams{ID: id, Email: email, CreatedAt: now.UnixMilli()}); err != nil {
		if pgUnique(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: id, Email: email, CreatedAt: now}, nil
}
func (r pgRepos) GetByID(ctx context.Context, id string) (*domain.User, error) {
	u, err := r.q.GetUser(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &domain.User{ID: u.ID, Email: u.Email, CreatedAt: time.UnixMilli(u.CreatedAt).UTC()}, nil
}

type pgAreas struct{ q *sqlcpg.Queries }

func (r pgAreas) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.q.CreateArea(ctx, sqlcpg.CreateAreaParams{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude})
}
func (r pgAreas) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	rows, err := r.q.ListAreasByUser(ctx, sqlcpg.ListAreasByUserParams{UserID: userID, Lim: int32(limit)})
	if err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(rows))
	for i, a := range rows {
		out[i] = domain.WatchArea{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}
	}
	return out, nil
}

type pgQuakes struct{ q *sqlcpg.Queries }

func (r pgQuakes) Insert(ctx context.Context, q domain.Quake) error {
	return r.q.InsertQuake(ctx, sqlcpg.InsertQuakeParams{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: q.Time.UnixMilli(), Lat: q.Lat, Lon: q.Lon})
}
func (r pgQuakes) Upsert(ctx context.Context, q domain.Quake) error {
	return r.q.UpsertQuake(ctx, sqlcpg.UpsertQuakeParams{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: q.Time.UnixMilli(), Lat: q.Lat, Lon: q.Lon})
}
func (r pgQuakes) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	rows, err := r.q.ListRecentQuakes(ctx, sqlcpg.ListRecentQuakesParams{Since: since.UnixMilli(), MinMag: minMag, Lim: int32(limit)})
	if err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(rows))
	for i, q := range rows {
		out[i] = domain.Quake{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: time.UnixMilli(q.Time).UTC(), Lat: q.Lat, Lon: q.Lon}
	}
	return out, nil
}

type pgAlerts struct{ q *sqlcpg.Queries }

func (r pgAlerts) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.q.CreateAlert(ctx, sqlcpg.CreateAlertParams{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: a.SentAt.UnixMilli()})
}
func (r pgAlerts) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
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

func pgReposOf(q *sqlcpg.Queries) domain.Repos {
	return domain.Repos{Users: pgRepos{q}, Areas: pgAreas{q}, Quakes: pgQuakes{q}, Alerts: pgAlerts{q}}
}

func openPG(ctx context.Context, o domain.OpenOpts) (*domain.Layer, error) {
	cfg, err := pgxpool.ParseConfig(env.PGURL(N))
	if err != nil {
		return nil, err
	}
	if o.Pool > 0 {
		cfg.MaxConns = int32(o.Pool)
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, err
	}
	q := sqlcpg.New(pool)
	return &domain.Layer{
		Repos: pgReposOf(q),
		Tx: func(ctx context.Context, fn func(ctx context.Context, r domain.Repos) error) error {
			tx, err := pool.Begin(ctx)
			if err != nil {
				return err
			}
			if err := fn(ctx, pgReposOf(q.WithTx(tx))); err != nil {
				_ = tx.Rollback(ctx)
				return err
			}
			return tx.Commit(ctx)
		},
		Close: func() error { pool.Close(); return nil },
	}, nil
}
