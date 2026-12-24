// Quake Watch API contract subset, Go huma (code-first).
// `go run . openapi` prints the OpenAPI 3.1 spec; `go run . serve` runs the server (PORT, default 56413).
package main

import (
	"context"
	"fmt"
	"net/http"
	"os"
	"sync"

	"github.com/danielgtaylor/huma/v2"
	"github.com/danielgtaylor/huma/v2/adapters/humago"
)

type Quake struct {
	ID    string  `json:"id"`
	Mag   float64 `json:"mag"`
	Place string  `json:"place"`
	Time  int64   `json:"time"`
	Lat   float64 `json:"lat"`
	Lon   float64 `json:"lon"`
}
type AreaInput struct {
	Name         string  `json:"name" minLength:"1" maxLength:"80"`
	Lat          float64 `json:"lat" minimum:"-90" maximum:"90"`
	Lon          float64 `json:"lon" minimum:"-180" maximum:"180"`
	RadiusKm     float64 `json:"radiusKm" minimum:"1" maximum:"500"`
	MinMagnitude float64 `json:"minMagnitude" minimum:"0" maximum:"10"`
}
type Area struct {
	ID int64 `json:"id"`
	AreaInput
}

type QuakesIn struct {
	MinMag float64 `query:"minMag" minimum:"0" maximum:"10" required:"false"`
}
type QuakesOut struct{ Body []Quake }
type AreasOut struct{ Body []Area }
type AddIn struct {
	Authorization string `header:"Authorization" required:"false" doc:"Bearer token"`
	Body          AreaInput
}
type ListIn struct {
	Authorization string `header:"Authorization" required:"false" doc:"Bearer token"`
}
type AddOut struct {
	Status int
	Body   Area
}

var (
	mu     sync.Mutex
	areas  = []Area{}
	quakes = []Quake{{ID: "q1", Mag: 5.4, Place: "Tokyo", Time: 1766100000000, Lat: 35.7, Lon: 139.8}}
)

func newAPI(mux *http.ServeMux) huma.API {
	cfg := huma.DefaultConfig("Quake Watch API", "0.1.0")
	cfg.Components.SecuritySchemes = map[string]*huma.SecurityScheme{
		"bearerAuth": {Type: "http", Scheme: "bearer", BearerFormat: "JWT"},
	}
	cfg.Info.Description = "Quake feed and watch areas."
	cfg.Info.Contact = &huma.Contact{Name: "Quake Watch maintainers", URL: "https://example.com/contact"}
	cfg.Servers = []*huma.Server{{URL: "http://127.0.0.1:56413"}}
	cfg.Tags = []*huma.Tag{{Name: "quakes", Description: "Public quake data"}, {Name: "areas", Description: "Watch areas"}}
	api := humago.New(mux, cfg)
	sec := []map[string][]string{{"bearerAuth": {}}}

	huma.Register(api, huma.Operation{OperationID: "list-quakes", Method: http.MethodGet, Path: "/public/quakes",
		Summary: "List recent quakes", Description: "Up to 50 recent quakes, optionally filtered by minimum magnitude.", Tags: []string{"quakes"}},
		func(ctx context.Context, in *QuakesIn) (*QuakesOut, error) {
			out := []Quake{}
			for _, q := range quakes {
				if q.Mag >= in.MinMag {
					out = append(out, q)
				}
			}
			return &QuakesOut{Body: out}, nil
		})
	huma.Register(api, huma.Operation{OperationID: "list-areas", Method: http.MethodGet, Path: "/me/areas",
		Summary: "List my watch areas", Description: "Watch areas of the signed-in user.", Tags: []string{"areas"}, Security: sec, Errors: []int{401}},
		func(ctx context.Context, in *ListIn) (*AreasOut, error) {
			if in.Authorization != "Bearer demo" {
				return nil, huma.Error401Unauthorized("unauthorized")
			}
			return &AreasOut{Body: areas}, nil
		})
	huma.Register(api, huma.Operation{OperationID: "add-area", Method: http.MethodPost, Path: "/me/areas",
		Summary: "Add a watch area", Description: "Creates a watch area. Alerts fire for quakes inside it.", Tags: []string{"areas"}, Security: sec, DefaultStatus: 201, Errors: []int{400, 401}},
		func(ctx context.Context, in *AddIn) (*AddOut, error) {
			if in.Authorization != "Bearer demo" {
				return nil, huma.Error401Unauthorized("unauthorized")
			}
			mu.Lock()
			defer mu.Unlock()
			a := Area{ID: int64(len(areas) + 1), AreaInput: in.Body}
			areas = append(areas, a)
			return &AddOut{Status: 201, Body: a}, nil
		})
	return api
}

func main() {
	mux := http.NewServeMux()
	api := newAPI(mux)
	if len(os.Args) > 1 && os.Args[1] == "openapi" {
		b, err := api.OpenAPI().YAML()
		if err != nil {
			panic(err)
		}
		os.Stdout.Write(b)
		return
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "56413"
	}
	fmt.Fprintln(os.Stderr, "listening", port)
	http.ListenAndServe("127.0.0.1:"+port, mux)
}
