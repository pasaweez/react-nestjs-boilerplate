// Quake Watch MCP server, mark3labs/mcp-go.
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

	"github.com/mark3labs/mcp-go/mcp"
	"github.com/mark3labs/mcp-go/server"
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

func distKm(lat1, lon1, lat2, lon2 float64) float64 {
	r := func(d float64) float64 { return d * math.Pi / 180 }
	a := math.Pow(math.Sin(r(lat2-lat1)/2), 2) + math.Cos(r(lat1))*math.Cos(r(lat2))*math.Pow(math.Sin(r(lon2-lon1)/2), 2)
	return 6371 * 2 * math.Asin(math.Sqrt(a))
}

func quakesNear(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	lat, err1 := req.RequireFloat("lat")
	lon, err2 := req.RequireFloat("lon")
	radius, err3 := req.RequireFloat("radiusKm")
	if err1 != nil || err2 != nil || err3 != nil {
		return mcp.NewToolResultError("lat, lon and radiusKm are required numbers"), nil
	}
	minMag := req.GetFloat("minMag", 0)
	rows, err := db.QueryContext(ctx, `SELECT id,mag,place,time,lat,lon FROM quakes WHERE mag >= ?`, minMag)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []Quake{}
	for rows.Next() {
		var q Quake
		if err := rows.Scan(&q.ID, &q.Mag, &q.Place, &q.Time, &q.Lat, &q.Lon); err != nil {
			return nil, err
		}
		q.DistanceKm = int(math.Round(distKm(lat, lon, q.Lat, q.Lon)))
		if float64(q.DistanceKm) <= radius {
			out = append(out, q)
		}
	}
	sort.Slice(out, func(i, j int) bool { return out[i].DistanceKm < out[j].DistanceKm })
	if len(out) > 20 {
		out = out[:20]
	}
	return mcp.NewToolResultJSON(map[string]any{"quakes": out})
}

func addWatchArea(ctx context.Context, req mcp.CallToolRequest) (*mcp.CallToolResult, error) {
	name, e0 := req.RequireString("name")
	lat, e1 := req.RequireFloat("lat")
	lon, e2 := req.RequireFloat("lon")
	radius, e3 := req.RequireFloat("radiusKm")
	minMag, e4 := req.RequireFloat("minMagnitude")
	if e0 != nil || e1 != nil || e2 != nil || e3 != nil || e4 != nil {
		return mcp.NewToolResultError("name, lat, lon, radiusKm, minMagnitude are required"), nil
	}
	r, err := db.ExecContext(ctx, `INSERT INTO watch_areas(name,lat,lon,radius_km,min_magnitude) VALUES (?,?,?,?,?)`, name, lat, lon, radius, minMag)
	if err != nil {
		return nil, err
	}
	id, _ := r.LastInsertId()
	return mcp.NewToolResultJSON(map[string]any{"id": id, "name": name, "lat": lat, "lon": lon, "radiusKm": radius, "minMagnitude": minMag})
}

func readQuake(ctx context.Context, req mcp.ReadResourceRequest) ([]mcp.ResourceContents, error) {
	id := strings.TrimPrefix(req.Params.URI, "quake://")
	var q Quake
	err := db.QueryRowContext(ctx, `SELECT id,mag,place,time,lat,lon FROM quakes WHERE id=?`, id).Scan(&q.ID, &q.Mag, &q.Place, &q.Time, &q.Lat, &q.Lon)
	if err != nil {
		return nil, fmt.Errorf("quake %s not found", id)
	}
	b, _ := json.Marshal(q)
	return []mcp.ResourceContents{mcp.TextResourceContents{URI: req.Params.URI, MIMEType: "application/json", Text: string(b)}}, nil
}

func buildServer() *server.MCPServer {
	s := server.NewMCPServer("quake-watch", "0.1.0", server.WithToolCapabilities(false), server.WithResourceCapabilities(false, false))
	s.AddTool(mcp.NewTool("quakes_near",
		mcp.WithDescription("List quakes within radiusKm of a point with magnitude >= minMag"),
		mcp.WithNumber("lat", mcp.Required(), mcp.Min(-90), mcp.Max(90)),
		mcp.WithNumber("lon", mcp.Required(), mcp.Min(-180), mcp.Max(180)),
		mcp.WithNumber("radiusKm", mcp.Required(), mcp.Min(0), mcp.Max(20000)),
		mcp.WithNumber("minMag", mcp.Min(0), mcp.Max(10), mcp.DefaultNumber(0)),
	), quakesNear)
	s.AddTool(mcp.NewTool("add_watch_area",
		mcp.WithDescription("Save a watch area; alerts fire for quakes inside it"),
		mcp.WithString("name", mcp.Required(), mcp.MinLength(1), mcp.MaxLength(80)),
		mcp.WithNumber("lat", mcp.Required(), mcp.Min(-90), mcp.Max(90)),
		mcp.WithNumber("lon", mcp.Required(), mcp.Min(-180), mcp.Max(180)),
		mcp.WithNumber("radiusKm", mcp.Required(), mcp.Min(1), mcp.Max(500)),
		mcp.WithNumber("minMagnitude", mcp.Required(), mcp.Min(0), mcp.Max(10)),
	), addWatchArea)
	s.AddResourceTemplate(mcp.NewResourceTemplate("quake://{id}", "quake", mcp.WithTemplateDescription("One quake by id"), mcp.WithTemplateMIMEType("application/json")), readQuake)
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
	s := buildServer()
	if os.Getenv("MODE") != "http" {
		if err := server.ServeStdio(s); err != nil {
			fmt.Fprintln(os.Stderr, err)
			os.Exit(1)
		}
		return
	}
	var h http.Handler = server.NewStreamableHTTPServer(s)
	if tok := os.Getenv("MCP_TOKEN"); tok != "" {
		next := h
		h = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "Bearer "+tok {
				w.Header().Set("WWW-Authenticate", `Bearer scope="mcp"`)
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
	addr := "127.0.0.1:" + os.Getenv("PORT")
	if os.Getenv("PORT") == "" {
		addr = "127.0.0.1:56403"
	}
	mux := http.NewServeMux()
	mux.Handle("/mcp", h)
	fmt.Fprintln(os.Stderr, "listening", addr)
	if err := http.ListenAndServe(addr, mux); err != nil {
		panic(err)
	}
}
