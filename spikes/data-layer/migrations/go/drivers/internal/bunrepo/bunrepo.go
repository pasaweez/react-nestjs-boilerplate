// bun adapter: common repo code over bun.IDB. open.go holds the per-DB parts.
package bunrepo

import (
	"context"
	"database/sql"
	"errors"
	"time"

	"dlgo/internal/domain"

	"github.com/uptrace/bun"
)

type userM struct {
	bun.BaseModel `bun:"table:users"`
	ID            string `bun:"id,pk,type:text"`
	Email         string `bun:"email,notnull,unique,type:text"`
	CreatedAt     int64  `bun:"created_at,notnull"`
}
type areaM struct {
	bun.BaseModel `bun:"table:watch_areas"`
	ID            string  `bun:"id,pk,type:text"`
	UserID        string  `bun:"user_id,notnull,type:text"`
	Name          string  `bun:"name,notnull,type:text"`
	Lat           float64 `bun:"lat,notnull"`
	Lon           float64 `bun:"lon,notnull"`
	RadiusKm      float64 `bun:"radius_km,notnull"`
	MinMagnitude  float64 `bun:"min_magnitude,notnull"`
	User          *userM  `bun:"rel:belongs-to,join:user_id=id"`
}
type alertM struct {
	bun.BaseModel `bun:"table:alerts"`
	ID            string  `bun:"id,pk,type:text"`
	AreaID        string  `bun:"area_id,notnull,type:text"`
	Area          *areaM  `bun:"rel:belongs-to,join:area_id=id"`
	QuakeID       string  `bun:"quake_id,notnull,type:text"`
	Quake         *quakeM `bun:"rel:belongs-to,join:quake_id=id"`
	SentAt        int64   `bun:"sent_at,notnull"`
}

type quakeM struct {
	bun.BaseModel `bun:"table:quakes"`
	ID            string  `bun:"id,pk,type:text"`
	Mag           float64 `bun:"mag,notnull"`
	Place         string  `bun:"place,notnull,type:text"`
	Time          int64   `bun:"time,notnull"`
	Lat           float64 `bun:"lat,notnull"`
	Lon           float64 `bun:"lon,notnull"`
}

func fromMs(v int64) time.Time { return time.UnixMilli(v).UTC() }

// isUnique is supplied per driver (see open.go).
type repos struct {
	db       bun.IDB
	isUnique func(error) bool
}

func (r repos) Create(ctx context.Context, email, id string) (domain.User, error) {
	if id == "" {
		id = domain.NewID()
	}
	now := time.Now().UTC().Truncate(time.Millisecond)
	if _, err := r.db.NewInsert().Model(&userM{ID: id, Email: email, CreatedAt: now.UnixMilli()}).Exec(ctx); err != nil {
		if r.isUnique(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: id, Email: email, CreatedAt: now}, nil
}
func (r repos) GetByID(ctx context.Context, id string) (*domain.User, error) {
	u := new(userM)
	err := r.db.NewSelect().Model(u).Where("id = ?", id).Scan(ctx)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &domain.User{ID: u.ID, Email: u.Email, CreatedAt: fromMs(u.CreatedAt)}, nil
}

type areaRepo struct{ db bun.IDB }

func (r areaRepo) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	_, err := r.db.NewInsert().Model(&areaM{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}).Exec(ctx)
	return a, err
}
func (r areaRepo) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	var rows []areaM
	if err := r.db.NewSelect().Model(&rows).Where("user_id = ?", userID).Limit(int64(limit)).Scan(ctx); err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(rows))
	for i, a := range rows {
		out[i] = domain.WatchArea{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}
	}
	return out, nil
}

type quakeRepo struct{ db bun.IDB }

func qm(q domain.Quake) *quakeM {
	return &quakeM{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: q.Time.UnixMilli(), Lat: q.Lat, Lon: q.Lon}
}
func (r quakeRepo) Insert(ctx context.Context, q domain.Quake) error {
	_, err := r.db.NewInsert().Model(qm(q)).Exec(ctx)
	return err
}
func (r quakeRepo) Upsert(ctx context.Context, q domain.Quake) error {
	_, err := r.db.NewInsert().Model(qm(q)).On("CONFLICT (id) DO UPDATE").
		Set("mag = EXCLUDED.mag").Set("place = EXCLUDED.place").Set("time = EXCLUDED.time").Set("lat = EXCLUDED.lat").Set("lon = EXCLUDED.lon").Exec(ctx)
	return err
}
func (r quakeRepo) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	var rows []quakeM
	if err := r.db.NewSelect().Model(&rows).Where("time >= ?", since.UnixMilli()).Where("mag >= ?", minMag).Order("time DESC").Limit(int64(limit)).Scan(ctx); err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(rows))
	for i, q := range rows {
		out[i] = domain.Quake{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: fromMs(q.Time), Lat: q.Lat, Lon: q.Lon}
	}
	return out, nil
}

type alertRepo struct{ db bun.IDB }

func (r alertRepo) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	_, err := r.db.NewInsert().Model(&alertM{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: a.SentAt.UnixMilli()}).Exec(ctx)
	return a, err
}
func (r alertRepo) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
	var rows []alertM
	if err := r.db.NewSelect().Model(&rows).Where("area_id = ?", areaID).Scan(ctx); err != nil {
		return nil, err
	}
	out := make([]domain.Alert, len(rows))
	for i, a := range rows {
		out[i] = domain.Alert{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: fromMs(a.SentAt)}
	}
	return out, nil
}

func reposOf(db bun.IDB, isUnique func(error) bool) domain.Repos {
	return domain.Repos{Users: repos{db, isUnique}, Areas: areaRepo{db}, Quakes: quakeRepo{db}, Alerts: alertRepo{db}}
}

func layer(db *bun.DB, isUnique func(error) bool) *domain.Layer {
	return &domain.Layer{
		Repos: reposOf(db, isUnique),
		Tx: func(ctx context.Context, fn func(ctx context.Context, r domain.Repos) error) error {
			return db.RunInTx(ctx, nil, func(ctx context.Context, tx bun.Tx) error { return fn(ctx, reposOf(tx, isUnique)) })
		},
		Close: db.Close,
	}
}

func createSchema(ctx context.Context, db *bun.DB) error {
	for _, m := range []any{(*userM)(nil), (*areaM)(nil), (*quakeM)(nil), (*alertM)(nil)} {
		if _, err := db.NewCreateTable().Model(m).WithForeignKeys().Exec(ctx); err != nil {
			return err
		}
	}
	idx := []struct{ n, t, c string }{{"watch_areas_user_id", "watch_areas", "user_id"}, {"quakes_time", "quakes", "time"}, {"quakes_mag", "quakes", "mag"}, {"alerts_area_id", "alerts", "area_id"}}
	for _, i := range idx {
		if _, err := db.NewCreateIndex().Index(i.n).Table(i.t).Column(i.c).Exec(ctx); err != nil {
			return err
		}
	}
	return nil
}
