package upperrepo

import (
	"context"
	"errors"
	"fmt"
	"time"

	"dlgo/internal/domain"
	"dlgo/internal/env"

	"github.com/upper/db/v4"
	umongo "github.com/upper/db/v4/adapter/mongo"
	usqlite "github.com/upper/db/v4/adapter/sqlite"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

const N = "upperdb"

// upper/db logs at Warn by default: errors (every unique violation) and queries slower than 100 ms, with a stack trace.
func init() { db.LC().SetLevel(db.LogLevelFatal) }

// upper/db has no schema tool or migrations: SQLite DDL by hand, Mongo collections and indexes by the raw driver.
var sqliteDDL = []string{
	`CREATE TABLE users (_id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, created_at DATETIME NOT NULL)`,
	`CREATE TABLE watch_areas (_id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(_id), name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, radius_km REAL NOT NULL, min_magnitude REAL NOT NULL)`,
	`CREATE INDEX watch_areas_user_id ON watch_areas(user_id)`,
	`CREATE TABLE quakes (_id TEXT PRIMARY KEY, mag REAL NOT NULL, place TEXT NOT NULL, time DATETIME NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL)`,
	`CREATE INDEX quakes_time ON quakes(time)`,
	`CREATE INDEX quakes_mag ON quakes(mag)`,
	`CREATE TABLE alerts (_id TEXT PRIMARY KEY, area_id TEXT NOT NULL REFERENCES watch_areas(_id), quake_id TEXT NOT NULL, sent_at DATETIME NOT NULL)`,
	`CREATE INDEX alerts_area_id ON alerts(area_id)`,
}

func sqliteURL() usqlite.ConnectionURL {
	return usqlite.ConnectionURL{Database: env.SQLitePath(N), Options: map[string]string{"_journal_mode": "WAL", "_synchronous": "NORMAL", "_foreign_keys": "on"}}
}
func mongoURL() umongo.ConnectionURL {
	return umongo.ConnectionURL{Host: env.MongoHost(), Database: env.DBName(N), Options: map[string]string{"replicaSet": "rs0"}}
}

func Candidate() domain.Candidate {
	return domain.Candidate{
		Name: N, Supports: []string{"sqlite", "mongodb"},
		Setup: func(ctx context.Context, dbt string) error {
			switch dbt {
			case "sqlite":
				env.RemoveSQLite(N)
				s, err := usqlite.Open(sqliteURL())
				if err != nil {
					return err
				}
				defer s.Close()
				for _, q := range sqliteDDL {
					if _, err := s.SQL().Exec(q); err != nil {
						return err
					}
				}
				return nil
			case "mongodb":
				if err := env.DropMongo(ctx, N); err != nil {
					return err
				}
				cl, err := mongo.Connect(options.Client().ApplyURI(env.MongoURL(N)))
				if err != nil {
					return err
				}
				defer cl.Disconnect(ctx)
				d := cl.Database(env.DBName(N))
				for _, n := range []string{"users", "watch_areas", "quakes", "alerts"} {
					if err := d.CreateCollection(ctx, n); err != nil {
						return err
					}
				}
				idx := func(c string, k bson.D, uniq bool) error {
					_, err := d.Collection(c).Indexes().CreateOne(ctx, mongo.IndexModel{Keys: k, Options: options.Index().SetUnique(uniq)})
					return err
				}
				for _, e := range []error{idx("users", bson.D{{Key: "email", Value: 1}}, true), idx("watch_areas", bson.D{{Key: "user_id", Value: 1}}, false),
					idx("alerts", bson.D{{Key: "area_id", Value: 1}}, false), idx("quakes", bson.D{{Key: "time", Value: -1}}, false), idx("quakes", bson.D{{Key: "mag", Value: 1}}, false)} {
					if e != nil {
						return e
					}
				}
				return nil
			}
			return fmt.Errorf("unknown db %s", dbt)
		},
		Open: func(ctx context.Context, dbt string, o domain.OpenOpts) (*domain.Layer, error) {
			switch dbt {
			case "sqlite":
				s, err := usqlite.Open(sqliteURL())
				if err != nil {
					return nil, err
				}
				if o.Pool > 0 {
					s.SetMaxOpenConns(o.Pool)
				}
				return &domain.Layer{
					Repos: repos(s),
					Tx: func(ctx context.Context, fn func(context.Context, domain.Repos) error) error {
						return s.Tx(func(tx db.Session) error { return fn(ctx, repos(tx)) })
					},
					Close: s.Close,
				}, nil
			case "mongodb":
				s, err := umongo.Open(mongoURL())
				if err != nil {
					return nil, err
				}
				cl := s.Driver().(*mongo.Client)
				d := cl.Database(env.DBName(N))
				return &domain.Layer{
					Repos: repos(s),
					// upper/db's Mongo adapter returns db.ErrNotSupportedByAdapter from Tx() and runs every call with
					// context.Background(), so a session context cannot reach it. Transactions use the raw driver.
					Tx: func(ctx context.Context, fn func(context.Context, domain.Repos) error) error {
						sess, err := cl.StartSession()
						if err != nil {
							return err
						}
						defer sess.EndSession(ctx)
						_, err = sess.WithTransaction(ctx, func(tctx context.Context) (any, error) { return nil, fn(tctx, mongoTxRepos(d)) })
						return err
					},
					Close: s.Close,
				}, nil
			}
			return nil, fmt.Errorf("unknown db %s", dbt)
		},
	}
}

var errTxRepo = errors.New("upperrepo: repo not implemented inside a Mongo transaction")

// mongoTxRepos: raw-driver repos with the same document shape, used only inside Mongo transactions.
// Only users and areas are written (all the contract and the bench use in a transaction).
func mongoTxRepos(d *mongo.Database) domain.Repos {
	return domain.Repos{Users: txUsers{d}, Areas: txAreas{d}, Quakes: nil, Alerts: nil}
}

type txUsers struct{ d *mongo.Database }

func (r txUsers) Create(ctx context.Context, email, id string) (domain.User, error) {
	row := userRow{idOr(id), email, time.Now().UTC().Truncate(time.Millisecond)}
	if _, err := r.d.Collection("users").InsertOne(ctx, row); err != nil {
		if isDup(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: row.ID, Email: email, CreatedAt: row.CreatedAt}, nil
}
func (r txUsers) GetByID(context.Context, string) (*domain.User, error) { return nil, errTxRepo }

type txAreas struct{ d *mongo.Database }

func (r txAreas) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	a.ID = idOr(a.ID)
	_, err := r.d.Collection("watch_areas").InsertOne(ctx, areaRow{a.ID, a.UserID, a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude})
	return a, err
}
func (r txAreas) ListByUser(context.Context, string, int) ([]domain.WatchArea, error) {
	return nil, errTxRepo
}
