package server

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"net/netip"
	"os"
	"testing"

	"example.com/rnb/api-go/gen"
	"github.com/moby/moby/api/types/container"
	"github.com/moby/moby/api/types/network"
	"github.com/testcontainers/testcontainers-go"
	tcmongo "github.com/testcontainers/testcontainers-go/modules/mongodb"
	"go.mongodb.org/mongo-driver/v2/mongo"
	"go.mongodb.org/mongo-driver/v2/mongo/options"
)

func TestListQuakes(t *testing.T) {
	ctx := context.Background()
	// fixed name and host port (parallel-run rules)
	ctr, err := tcmongo.Run(ctx, "mongo:7", tcmongo.WithReplicaSet("rs0"),
		testcontainers.WithHostConfigModifier(func(hc *container.HostConfig) {
			hc.PortBindings = network.PortMap{network.MustParsePort("27017/tcp"): []network.PortBinding{{HostIP: netip.MustParseAddr("127.0.0.1"), HostPort: "56521"}}}
		}),
		testcontainers.CustomizeRequest(testcontainers.GenericContainerRequest{ContainerRequest: testcontainers.ContainerRequest{Name: "tool-mongo-go"}}))
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = testcontainers.TerminateContainer(ctr) }()
	uri, err := ctr.ConnectionString(ctx)
	if err != nil {
		t.Fatal(err)
	}
	c, err := mongo.Connect(options.Client().ApplyURI(uri).SetDirect(true))
	if err != nil {
		t.Fatal(err)
	}
	defer c.Disconnect(ctx)
	db := c.Database(os.Getenv("DBN") + "t")
	_, err = db.Collection("quakes").InsertMany(ctx, []any{
		gen.Quake{Id: "a", Place: "A", Mag: 3, Lat: 1, Lon: 2, Time: 1},
		gen.Quake{Id: "b", Place: "B", Mag: 6, Lat: 1, Lon: 2, Time: 2},
	})
	if err != nil {
		t.Fatal(err)
	}
	rr := httptest.NewRecorder()
	New(db).ServeHTTP(rr, httptest.NewRequest("GET", "/quakes?minMag=4", nil))
	var got []gen.Quake
	if err := json.Unmarshal(rr.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if rr.Code != 200 || len(got) != 1 || got[0].Id != "b" {
		t.Fatalf("code=%d got=%v", rr.Code, got)
	}
	rr = httptest.NewRecorder()
	New(db).ServeHTTP(rr, httptest.NewRequest("GET", "/quakes?minMag=abc", nil))
	if rr.Code != 400 {
		t.Fatalf("want 400 got %d", rr.Code)
	}
}
