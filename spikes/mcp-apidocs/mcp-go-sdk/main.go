// Quake Watch MCP server, official Go SDK (modelcontextprotocol/go-sdk).
// MODE=stdio (default) or MODE=http (PORT, optional MCP_TOKEN for bearer auth).
package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"os"
	"sort"
	"strings"
	"time"

	"github.com/modelcontextprotocol/go-sdk/auth"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	_ "modernc.org/sqlite"
)

var db *sql.DB

type Quake struct {
	ID         string  `json:"id"`
	Mag        float64 `json:"mag"`
	Place      string  `json:"place"`
	Time       int64   `json:"time"`
	Lat        float64 `json:"lat"`
	Lon        float64 `json:"lon"`
	DistanceKm int     `json:"distanceKm,omitempty"`
}

type NearIn struct {
	Lat      float64 `json:"lat" jsonschema:"latitude in degrees, -90 to 90"`
	Lon      float64 `json:"lon" jsonschema:"longitude in degrees, -180 to 180"`
	RadiusKm float64 `json:"radiusKm" jsonschema:"radius in km, above 0 up to 20000"`
	MinMag   float64 `json:"minMag,omitempty" jsonschema:"minimum magnitude, 0 to 10"`
}
type NearOut struct {
	Quakes []Quake `json:"quakes"`
}
type AreaIn struct {
	Name         string  `json:"name" jsonschema:"area name, 1 to 80 characters"`
	Lat          float64 `json:"lat" jsonschema:"latitude, -90 to 90"`
	Lon          float64 `json:"lon" jsonschema:"longitude, -180 to 180"`
	RadiusKm     float64 `json:"radiusKm" jsonschema:"radius km, 1 to 500"`
	MinMagnitude float64 `json:"minMagnitude" jsonschema:"minimum magnitude, 0 to 10"`
}
type AreaOut struct {
	ID int64 `json:"id"`
	AreaIn
}

func distKm(lat1, lon1, lat2, lon2 float64) float64 {
	r := func(d float64) float64 { return d * math.Pi / 180 }
	a := math.Pow(math.Sin(r(lat2-lat1)/2), 2) + math.Cos(r(lat1))*math.Cos(r(lat2))*math.Pow(math.Sin(r(lon2-lon1)/2), 2)
	return 6371 * 2 * math.Asin(math.Sqrt(a))
}

func quakesNear(ctx context.Context, _ *mcp.CallToolRequest, in NearIn) (*mcp.CallToolResult, NearOut, error) {
	if in.Lat < -90 || in.Lat > 90 || in.Lon < -180 || in.Lon > 180 || in.RadiusKm <= 0 || in.RadiusKm > 20000 || in.MinMag < 0 || in.MinMag > 10 {
		return nil, NearOut{}, fmt.Errorf("invalid arguments")
	}
	rows, err := db.QueryContext(ctx, `SELECT id,mag,place,time,lat,lon FROM quakes WHERE mag >= ?`, in.MinMag)
	if err != nil {
		return nil, NearOut{}, err
	}
	defer rows.Close()
	out := NearOut{Quakes: []Quake{}}
	for rows.Next() {
		var q Quake
		if err := rows.Scan(&q.ID, &q.Mag, &q.Place, &q.Time, &q.Lat, &q.Lon); err != nil {
			return nil, out, err
		}
		q.DistanceKm = int(math.Round(distKm(in.Lat, in.Lon, q.Lat, q.Lon)))
		if float64(q.DistanceKm) <= in.RadiusKm {
			out.Quakes = append(out.Quakes, q)
		}
	}
	sort.Slice(out.Quakes, func(i, j int) bool { return out.Quakes[i].DistanceKm < out.Quakes[j].DistanceKm })
	if len(out.Quakes) > 20 {
		out.Quakes = out.Quakes[:20]
	}
	return nil, out, nil
}

func addWatchArea(ctx context.Context, _ *mcp.CallToolRequest, in AreaIn) (*mcp.CallToolResult, AreaOut, error) {
	if n := len(in.Name); n < 1 || n > 80 || in.Lat < -90 || in.Lat > 90 || in.Lon < -180 || in.Lon > 180 || in.RadiusKm < 1 || in.RadiusKm > 500 || in.MinMagnitude < 0 || in.MinMagnitude > 10 {
		return nil, AreaOut{}, fmt.Errorf("invalid arguments")
	}
	r, err := db.ExecContext(ctx, `INSERT INTO watch_areas(name,lat,lon,radius_km,min_magnitude) VALUES (?,?,?,?,?)`,
		in.Name, in.Lat, in.Lon, in.RadiusKm, in.MinMagnitude)
	if err != nil {
		return nil, AreaOut{}, err
	}
	id, _ := r.LastInsertId()
	return nil, AreaOut{ID: id, AreaIn: in}, nil
}

func readQuake(ctx context.Context, req *mcp.ReadResourceRequest) (*mcp.ReadResourceResult, error) {
	id := strings.TrimPrefix(req.Params.URI, "quake://")
	var q Quake
	err := db.QueryRowContext(ctx, `SELECT id,mag,place,time,lat,lon FROM quakes WHERE id=?`, id).Scan(&q.ID, &q.Mag, &q.Place, &q.Time, &q.Lat, &q.Lon)
	if err == sql.ErrNoRows {
		return nil, mcp.ResourceNotFoundError(req.Params.URI)
	}
	if err != nil {
		return nil, err
	}
	b, _ := json.Marshal(q)
	return &mcp.ReadResourceResult{Contents: []*mcp.ResourceContents{{URI: req.Params.URI, MIMEType: "application/json", Text: string(b)}}}, nil
}

func buildServer() *mcp.Server {
	s := mcp.NewServer(&mcp.Implementation{Name: "quake-watch", Version: "0.1.0"}, nil)
	mcp.AddTool(s, &mcp.Tool{Name: "quakes_near", Description: "List quakes within radiusKm of a point with magnitude >= minMag"}, quakesNear)
	mcp.AddTool(s, &mcp.Tool{Name: "add_watch_area", Description: "Save a watch area; alerts fire for quakes inside it"}, addWatchArea)
	s.AddResourceTemplate(&mcp.ResourceTemplate{Name: "quake", Title: "Quake", Description: "One quake by id", MIMEType: "application/json", URITemplate: "quake://{id}"}, readQuake)
	return s
}

func main() {
	var err error
	path := os.Getenv("DB_PATH")
	if path == "" {
		path = "../data/quakes.db"
	}
	if db, err = sql.Open("sqlite", path); err != nil {
		panic(err)
	}
	if os.Getenv("MODE") != "http" {
		if err := buildServer().Run(context.Background(), &mcp.StdioTransport{}); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	var h http.Handler = mcp.NewStreamableHTTPHandler(func(*http.Request) *mcp.Server { return buildServer() }, nil)
	if tok := os.Getenv("MCP_TOKEN"); tok != "" {
		verify := func(_ context.Context, t string, _ *http.Request) (*auth.TokenInfo, error) {
			if t != tok {
				return nil, auth.ErrInvalidToken
			}
			return &auth.TokenInfo{Scopes: []string{"mcp"}, Expiration: time.Now().Add(time.Hour)}, nil
		}
		h = auth.RequireBearerToken(verify, &auth.RequireBearerTokenOptions{Scopes: []string{"mcp"}})(h)
	}
	addr := "127.0.0.1:" + os.Getenv("PORT")
	if os.Getenv("PORT") == "" {
		addr = "127.0.0.1:56402"
	}
	fmt.Fprintln(os.Stderr, "listening", addr)
	if err := http.ListenAndServe(addr, h); err != nil {
		panic(err)
	}
}
