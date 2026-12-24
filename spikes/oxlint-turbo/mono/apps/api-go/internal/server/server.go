package server

import (
	"context"
	"encoding/json"
	"net/http"
	"strconv"

	"example.com/rnb/api-go/gen"
	"go.mongodb.org/mongo-driver/v2/bson"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

// New returns the router with one route: GET /quakes (same contract as the TS API).
func New(db *mongo.Database) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /quakes", func(w http.ResponseWriter, r *http.Request) {
		min := 0.0
		if raw := r.URL.Query().Get("minMag"); raw != "" {
			v, err := strconv.ParseFloat(raw, 64)
			if err != nil || v < 0 || v > 10 {
				w.Header().Set("content-type", "application/json")
				w.WriteHeader(http.StatusBadRequest)
				_ = json.NewEncoder(w).Encode(gen.Error{Error: "minMag must be 0..10"})
				return
			}
			min = v
		}
		cur, err := db.Collection("quakes").Find(context.Background(), bson.M{"mag": bson.M{"$gte": min}},
			options.Find().SetSort(bson.D{{Key: "time", Value: -1}}).SetLimit(50))
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		out := []gen.Quake{}
		if err := cur.All(context.Background(), &out); err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		w.Header().Set("content-type", "application/json")
		_ = json.NewEncoder(w).Encode(out)
	})
	return mux
}
