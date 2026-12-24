// GORM adapter. Common repo code + per-DB open/setup at the bottom (postgres.go, sqlite.go).
package gormrepo

import (
	"context"
	"errors"
	"time"

	"dlgo/internal/domain"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type userM struct {
	ID        string `gorm:"primaryKey;type:text"`
	Email     string `gorm:"uniqueIndex;not null;type:text"`
	CreatedAt int64  `gorm:"column:created_at;not null"`
}

func (userM) TableName() string { return "users" }

type areaM struct {
	ID           string  `gorm:"primaryKey;type:text"`
	UserID       string  `gorm:"column:user_id;not null;type:text;index:watch_areas_user_id"`
	User         userM   `gorm:"foreignKey:UserID;references:ID"`
	Name         string  `gorm:"not null;type:text"`
	Lat          float64 `gorm:"not null"`
	Lon          float64 `gorm:"not null"`
	RadiusKm     float64 `gorm:"column:radius_km;not null"`
	MinMagnitude float64 `gorm:"column:min_magnitude;not null"`
}

func (areaM) TableName() string { return "watch_areas" }

type alertM struct {
	ID      string `gorm:"primaryKey;type:text"`
	AreaID  string `gorm:"column:area_id;not null;type:text;index:alerts_area_id"`
	Area    areaM  `gorm:"foreignKey:AreaID;references:ID"`
	QuakeID string `gorm:"column:quake_id;not null;type:text"`
	Quake   quakeM `gorm:"foreignKey:QuakeID;references:ID"`
	SentAt  int64  `gorm:"column:sent_at;not null"`
}

func (alertM) TableName() string { return "alerts" }

type quakeM struct {
	ID    string  `gorm:"primaryKey;type:text"`
	Mag   float64 `gorm:"not null;index:quakes_mag"`
	Place string  `gorm:"not null;type:text"`
	Time  int64   `gorm:"not null;index:quakes_time"`
	Lat   float64 `gorm:"not null"`
	Lon   float64 `gorm:"not null"`
}

func (quakeM) TableName() string { return "quakes" }

func Models() []any { return []any{&userM{}, &areaM{}, &quakeM{}, &alertM{}} }

func ms(t time.Time) int64     { return t.UnixMilli() }
func fromMs(v int64) time.Time { return time.UnixMilli(v).UTC() }

type repos struct{ db *gorm.DB }

func (r repos) Create(ctx context.Context, email, id string) (domain.User, error) {
	if id == "" {
		id = domain.NewID()
	}
	now := time.Now().UTC().Truncate(time.Millisecond)
	if err := r.db.WithContext(ctx).Create(&userM{ID: id, Email: email, CreatedAt: ms(now)}).Error; err != nil {
		if errors.Is(err, gorm.ErrDuplicatedKey) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: id, Email: email, CreatedAt: now}, nil
}
func (r repos) GetByID(ctx context.Context, id string) (*domain.User, error) {
	var u userM
	err := r.db.WithContext(ctx).Where("id = ?", id).Take(&u).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	return &domain.User{ID: u.ID, Email: u.Email, CreatedAt: fromMs(u.CreatedAt)}, nil
}

type areaRepo struct{ db *gorm.DB }

func (r areaRepo) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	err := r.db.WithContext(ctx).Omit("User").Create(&areaM{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}).Error
	return a, err
}
func (r areaRepo) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	var rows []areaM
	if err := r.db.WithContext(ctx).Where("user_id = ?", userID).Limit(limit).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(rows))
	for i, a := range rows {
		out[i] = domain.WatchArea{ID: a.ID, UserID: a.UserID, Name: a.Name, Lat: a.Lat, Lon: a.Lon, RadiusKm: a.RadiusKm, MinMagnitude: a.MinMagnitude}
	}
	return out, nil
}

type quakeRepo struct{ db *gorm.DB }

func qm(q domain.Quake) *quakeM { return &quakeM{q.ID, q.Mag, q.Place, ms(q.Time), q.Lat, q.Lon} }
func (r quakeRepo) Insert(ctx context.Context, q domain.Quake) error {
	return r.db.WithContext(ctx).Create(qm(q)).Error
}
func (r quakeRepo) Upsert(ctx context.Context, q domain.Quake) error {
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{Columns: []clause.Column{{Name: "id"}}, DoUpdates: clause.AssignmentColumns([]string{"mag", "place", "time", "lat", "lon"})}).Create(qm(q)).Error
}
func (r quakeRepo) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	var rows []quakeM
	if err := r.db.WithContext(ctx).Where("time >= ? AND mag >= ?", ms(since), minMag).Order("time DESC").Limit(limit).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(rows))
	for i, q := range rows {
		out[i] = domain.Quake{ID: q.ID, Mag: q.Mag, Place: q.Place, Time: fromMs(q.Time), Lat: q.Lat, Lon: q.Lon}
	}
	return out, nil
}

type alertRepo struct{ db *gorm.DB }

func (r alertRepo) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	if a.ID == "" {
		a.ID = domain.NewID()
	}
	return a, r.db.WithContext(ctx).Omit("Area", "Quake").Create(&alertM{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: ms(a.SentAt)}).Error
}
func (r alertRepo) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
	var rows []alertM
	if err := r.db.WithContext(ctx).Where("area_id = ?", areaID).Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.Alert, len(rows))
	for i, a := range rows {
		out[i] = domain.Alert{ID: a.ID, AreaID: a.AreaID, QuakeID: a.QuakeID, SentAt: fromMs(a.SentAt)}
	}
	return out, nil
}

func reposOf(db *gorm.DB) domain.Repos {
	return domain.Repos{Users: repos{db}, Areas: areaRepo{db}, Quakes: quakeRepo{db}, Alerts: alertRepo{db}}
}

func layer(db *gorm.DB, closeFn func() error) *domain.Layer {
	return &domain.Layer{
		Repos: reposOf(db),
		Tx: func(ctx context.Context, fn func(ctx context.Context, r domain.Repos) error) error {
			return db.WithContext(ctx).Transaction(func(tx *gorm.DB) error { return fn(ctx, reposOf(tx)) })
		},
		Close: closeFn,
	}
}
