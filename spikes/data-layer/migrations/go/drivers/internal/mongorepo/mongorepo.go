// Package mongorepo is the official mongo-go-driver v2 adapter, shared by every Go candidate (counted once).
package mongorepo

import (
	"context"
	"time"

	"dlgo/internal/domain"
	"dlgo/internal/env"

	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

type userDoc struct {
	ID        bson.ObjectID `bson:"_id"`
	Email     string        `bson:"email"`
	CreatedAt time.Time     `bson:"createdAt"`
}
type areaDoc struct {
	ID           bson.ObjectID `bson:"_id"`
	UserID       bson.ObjectID `bson:"userId"`
	Name         string        `bson:"name"`
	Lat          float64       `bson:"lat"`
	Lon          float64       `bson:"lon"`
	RadiusKm     float64       `bson:"radiusKm"`
	MinMagnitude float64       `bson:"minMagnitude"`
}
type quakeDoc struct {
	ID    string    `bson:"_id"`
	Mag   float64   `bson:"mag"`
	Place string    `bson:"place"`
	Time  time.Time `bson:"time"`
	Lat   float64   `bson:"lat"`
	Lon   float64   `bson:"lon"`
}

type alertDoc struct {
	ID      bson.ObjectID `bson:"_id"`
	AreaID  bson.ObjectID `bson:"areaId"`
	QuakeID string        `bson:"quakeId"`
	SentAt  time.Time     `bson:"sentAt"`
}

type alerts struct{ db *mongo.Database }

func (r alerts) Create(ctx context.Context, a domain.Alert) (domain.Alert, error) {
	o, err := oid(a.ID)
	if err != nil {
		return a, err
	}
	ar, err := bson.ObjectIDFromHex(a.AreaID)
	if err != nil {
		return a, err
	}
	_, err = r.db.Collection("alerts").InsertOne(ctx, alertDoc{o, ar, a.QuakeID, a.SentAt})
	a.ID = o.Hex()
	return a, err
}
func (r alerts) ListByArea(ctx context.Context, areaID string) ([]domain.Alert, error) {
	ar, err := bson.ObjectIDFromHex(areaID)
	if err != nil {
		return nil, err
	}
	cur, err := r.db.Collection("alerts").Find(ctx, bson.D{{Key: "areaId", Value: ar}})
	if err != nil {
		return nil, err
	}
	var ds []alertDoc
	if err := cur.All(ctx, &ds); err != nil {
		return nil, err
	}
	out := make([]domain.Alert, len(ds))
	for i, d := range ds {
		out[i] = domain.Alert{ID: d.ID.Hex(), AreaID: d.AreaID.Hex(), QuakeID: d.QuakeID, SentAt: d.SentAt}
	}
	return out, nil
}

type repo struct{ db *mongo.Database }

func oid(s string) (bson.ObjectID, error) {
	if s == "" {
		return bson.NewObjectID(), nil
	}
	return bson.ObjectIDFromHex(s)
}

func (r repo) Create(ctx context.Context, email, id string) (domain.User, error) {
	o, err := oid(id)
	if err != nil {
		return domain.User{}, err
	}
	d := userDoc{ID: o, Email: email, CreatedAt: time.Now().UTC().Truncate(time.Millisecond)}
	if _, err := r.db.Collection("users").InsertOne(ctx, d); err != nil {
		if mongo.IsDuplicateKeyError(err) {
			return domain.User{}, domain.ErrDuplicateEmail
		}
		return domain.User{}, err
	}
	return domain.User{ID: o.Hex(), Email: email, CreatedAt: d.CreatedAt}, nil
}
func (r repo) GetByID(ctx context.Context, id string) (*domain.User, error) {
	o, err := bson.ObjectIDFromHex(id)
	if err != nil {
		return nil, err
	}
	var d userDoc
	if err := r.db.Collection("users").FindOne(ctx, bson.D{{Key: "_id", Value: o}}).Decode(&d); err != nil {
		if err == mongo.ErrNoDocuments {
			return nil, nil
		}
		return nil, err
	}
	return &domain.User{ID: d.ID.Hex(), Email: d.Email, CreatedAt: d.CreatedAt}, nil
}

type areas struct{ db *mongo.Database }

func (r areas) Create(ctx context.Context, a domain.WatchArea) (domain.WatchArea, error) {
	o, err := oid(a.ID)
	if err != nil {
		return a, err
	}
	u, err := bson.ObjectIDFromHex(a.UserID)
	if err != nil {
		return a, err
	}
	_, err = r.db.Collection("watch_areas").InsertOne(ctx, areaDoc{o, u, a.Name, a.Lat, a.Lon, a.RadiusKm, a.MinMagnitude})
	a.ID = o.Hex()
	return a, err
}
func (r areas) ListByUser(ctx context.Context, userID string, limit int) ([]domain.WatchArea, error) {
	u, err := bson.ObjectIDFromHex(userID)
	if err != nil {
		return nil, err
	}
	cur, err := r.db.Collection("watch_areas").Find(ctx, bson.D{{Key: "userId", Value: u}}, options.Find().SetLimit(int64(limit)))
	if err != nil {
		return nil, err
	}
	var ds []areaDoc
	if err := cur.All(ctx, &ds); err != nil {
		return nil, err
	}
	out := make([]domain.WatchArea, len(ds))
	for i, d := range ds {
		out[i] = domain.WatchArea{ID: d.ID.Hex(), UserID: d.UserID.Hex(), Name: d.Name, Lat: d.Lat, Lon: d.Lon, RadiusKm: d.RadiusKm, MinMagnitude: d.MinMagnitude}
	}
	return out, nil
}

type quakes struct{ db *mongo.Database }

func (r quakes) Insert(ctx context.Context, q domain.Quake) error {
	_, err := r.db.Collection("quakes").InsertOne(ctx, quakeDoc{q.ID, q.Mag, q.Place, q.Time, q.Lat, q.Lon})
	return err
}
func (r quakes) Upsert(ctx context.Context, q domain.Quake) error {
	_, err := r.db.Collection("quakes").UpdateOne(ctx, bson.D{{Key: "_id", Value: q.ID}},
		bson.D{{Key: "$set", Value: bson.D{{Key: "mag", Value: q.Mag}, {Key: "place", Value: q.Place}, {Key: "time", Value: q.Time}, {Key: "lat", Value: q.Lat}, {Key: "lon", Value: q.Lon}}}},
		options.UpdateOne().SetUpsert(true))
	return err
}
func (r quakes) ListRecent(ctx context.Context, since time.Time, minMag float64, limit int) ([]domain.Quake, error) {
	cur, err := r.db.Collection("quakes").Find(ctx,
		bson.D{{Key: "time", Value: bson.D{{Key: "$gte", Value: since}}}, {Key: "mag", Value: bson.D{{Key: "$gte", Value: minMag}}}},
		options.Find().SetSort(bson.D{{Key: "time", Value: -1}}).SetLimit(int64(limit)))
	if err != nil {
		return nil, err
	}
	var ds []quakeDoc
	if err := cur.All(ctx, &ds); err != nil {
		return nil, err
	}
	out := make([]domain.Quake, len(ds))
	for i, d := range ds {
		out[i] = domain.Quake{ID: d.ID, Mag: d.Mag, Place: d.Place, Time: d.Time, Lat: d.Lat, Lon: d.Lon}
	}
	return out, nil
}

func repos(db *mongo.Database) domain.Repos {
	return domain.Repos{Users: repo{db}, Areas: areas{db}, Quakes: quakes{db}, Alerts: alerts{db}}
}

func Setup(ctx context.Context, cand string) error {
	if err := env.DropMongo(ctx, cand); err != nil {
		return err
	}
	cl, err := mongo.Connect(options.Client().ApplyURI(env.MongoURL(cand)))
	if err != nil {
		return err
	}
	defer cl.Disconnect(ctx)
	db := cl.Database(env.DBName(cand))
	for _, n := range []string{"users", "watch_areas", "quakes", "alerts"} {
		if err := db.CreateCollection(ctx, n); err != nil {
			return err
		}
	}
	idx := func(coll string, m bson.D, unique bool) error {
		_, err := db.Collection(coll).Indexes().CreateOne(ctx, mongo.IndexModel{Keys: m, Options: options.Index().SetUnique(unique)})
		return err
	}
	if err := idx("users", bson.D{{Key: "email", Value: 1}}, true); err != nil {
		return err
	}
	if err := idx("watch_areas", bson.D{{Key: "userId", Value: 1}}, false); err != nil {
		return err
	}
	if err := idx("alerts", bson.D{{Key: "areaId", Value: 1}}, false); err != nil {
		return err
	}
	if err := idx("quakes", bson.D{{Key: "time", Value: -1}}, false); err != nil {
		return err
	}
	return idx("quakes", bson.D{{Key: "mag", Value: 1}}, false)
}

func Open(ctx context.Context, cand string, o domain.OpenOpts) (*domain.Layer, error) {
	opts := options.Client().ApplyURI(env.MongoURL(cand))
	if o.Pool > 0 {
		opts.SetMaxPoolSize(uint64(o.Pool))
	}
	cl, err := mongo.Connect(opts)
	if err != nil {
		return nil, err
	}
	db := cl.Database(env.DBName(cand))
	return &domain.Layer{
		Repos: repos(db),
		Tx: func(ctx context.Context, fn func(ctx context.Context, r domain.Repos) error) error {
			s, err := cl.StartSession()
			if err != nil {
				return err
			}
			defer s.EndSession(ctx)
			_, err = s.WithTransaction(ctx, func(tctx context.Context) (any, error) { return nil, fn(tctx, repos(db)) })
			return err
		},
		Close: func() error { return cl.Disconnect(ctx) },
	}, nil
}
