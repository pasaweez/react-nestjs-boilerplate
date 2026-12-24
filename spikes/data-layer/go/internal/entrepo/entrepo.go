// ent adapter: common repo code over *ent.Client (a Tx exposes the same builders via tx.Client()). open.go holds the per-DB parts.
package entrepo

import (
	"context"
	"time"

	"dlgo/ent"
	"dlgo/ent/alert"
	"dlgo/ent/quake"
	"dlgo/ent/user"
	"dlgo/ent/watcharea"
	"dlgo/internal/domain"
)

type repos struct{ c *ent.Client }

func (r repos) Create(ctx context.Context, email, id string) (domain.User, error) {
	if id == "" {
		id = domain.NewID()
	}
	now := time.Now().UTC().Truncate(time.Millisecond)
	if err := r.c.User.Create().SetID(id).SetEmail(email).SetCreatedAt(now.UnixMilli()).Exec(ctx); err != nil {
		if ent.IsConstraintError(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: id, Email: email, CreatedAt: now}, nil
}
func (r repos) GetByID(ctx context.Context, id string) (*domain.User, error) {
	u, err := r.c.User.Query().Where(user.ID(id)).Only(ctx)
	if ent.IsNotFound(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &domain.User{ID: u.ID, Email: u.Email, CreatedAt: time.UnixMilli(u.CreatedAt).UTC()}, nil
}

type areaRepo struct{ c *ent.Client }

func (r areaRepo) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.c.WatchArea.Create().SetID(a.ID).SetUserID(a.UserID).SetName(a.Name).SetLat(a.Lat).SetLon(a.Lon).SetRadiusKm(a.RadiusKm).SetMinMagnitude(a.MinMagnitude).Exec(ctx)
}
func (r areaRepo) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	rows, err := r.c.WatchArea.Query().Where(watcharea.UserID(userID)).Limit(limit).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(rows))
	for i, a := range rows {
		out[i] = domain.WatchArea{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}
	}
	return out, nil
}

type quakeRepo struct{ c *ent.Client }

func (r quakeRepo) create(q domain.Quake) *ent.QuakeCreate {
	return r.c.Quake.Create().SetID(q.ID).SetMag(q.Mag).SetPlace(q.Place).SetTime(q.Time.UnixMilli()).SetLat(q.Lat).SetLon(q.Lon)
}
func (r quakeRepo) Insert(ctx context.Context, q domain.Quake) error { return r.create(q).Exec(ctx) }
func (r quakeRepo) Upsert(ctx context.Context, q domain.Quake) error {
	return r.create(q).OnConflictColumns(quake.FieldID).UpdateNewValues().Exec(ctx)
}
func (r quakeRepo) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	rows, err := r.c.Quake.Query().Where(quake.TimeGTE(since.UnixMilli()), quake.MagGTE(minMag)).Order(ent.Desc(quake.FieldTime)).Limit(limit).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(rows))
	for i, q := range rows {
		out[i] = domain.Quake{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: time.UnixMilli(q.Time).UTC(), Lat: q.Lat, Lon: q.Lon}
	}
	return out, nil
}

type alertRepo struct{ c *ent.Client }

func (r alertRepo) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.c.Alert.Create().SetID(a.ID).SetAreaID(a.AreaID).SetQuakeID(a.QuakeID).SetSentAt(a.SentAt.UnixMilli()).Exec(ctx)
}
func (r alertRepo) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
	rows, err := r.c.Alert.Query().Where(alert.AreaID(areaID)).All(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]domain.Alert, len(rows))
	for i, a := range rows {
		out[i] = domain.Alert{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: time.UnixMilli(a.SentAt).UTC()}
	}
	return out, nil
}

func reposOf(c *ent.Client) domain.Repos {
	return domain.Repos{Users: repos{c}, Areas: areaRepo{c}, Quakes: quakeRepo{c}, Alerts: alertRepo{c}}
}

func layer(c *ent.Client) *domain.Layer {
	return &domain.Layer{
		Repos: reposOf(c),
		Tx: func(ctx context.Context, fn func(ctx context.Context, r domain.Repos) error) error {
			tx, err := c.Tx(ctx)
			if err != nil {
				return err
			}
			if err := fn(ctx, reposOf(tx.Client())); err != nil {
				_ = tx.Rollback()
				return err
			}
			return tx.Commit()
		},
		Close: c.Close,
	}
}
