package main

import (
	"context"
	"log"
	"net/http"
	"os"

	"example.com/rnb/api-go/internal/server"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

func main() {
	uri := os.Getenv("DB_URL")
	if uri == "" {
		uri = "mongodb://127.0.0.1:27017"
	}
	c, err := mongo.Connect(options.Client().ApplyURI(uri))
	if err != nil {
		log.Fatal(err)
	}
	defer c.Disconnect(context.Background())
	log.Fatal(http.ListenAndServe("127.0.0.1:56502", server.New(c.Database("quakes"))))
}
