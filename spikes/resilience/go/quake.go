package main

import (
	"encoding/json"
	"fmt"
)

type Quake struct {
	ID    string  `json:"id"`
	Mag   float64 `json:"mag"`
	Place string  `json:"place"`
	Time  int64   `json:"time"`
	Lon   float64 `json:"lon"`
	Lat   float64 `json:"lat"`
	Depth float64 `json:"depth"`
}

type feed struct {
	Type     string `json:"type"`
	Features []struct {
		ID         string `json:"id"`
		Properties struct {
			Mag   *float64 `json:"mag"`
			Place string   `json:"place"`
			Time  int64    `json:"time"`
		} `json:"properties"`
		Geometry *struct {
			Coordinates []float64 `json:"coordinates"`
		} `json:"geometry"`
	} `json:"features"`
}

// parseFeed validates the GeoJSON at the boundary. Events with null magnitude are skipped (USGS sends them).
func parseFeed(b []byte) ([]Quake, error) {
	var f feed
	if err := json.Unmarshal(b, &f); err != nil {
		return nil, fmt.Errorf("%w: %w", ErrBadData, err)
	}
	if f.Type != "FeatureCollection" || f.Features == nil {
		return nil, fmt.Errorf("%w: not a FeatureCollection", ErrBadData)
	}
	out := make([]Quake, 0, len(f.Features))
	for _, x := range f.Features {
		if x.Properties.Mag == nil {
			continue
		}
		if x.ID == "" || x.Geometry == nil || len(x.Geometry.Coordinates) < 3 {
			return nil, fmt.Errorf("%w: feature %q incomplete", ErrBadData, x.ID)
		}
		c := x.Geometry.Coordinates
		out = append(out, Quake{x.ID, *x.Properties.Mag, x.Properties.Place, x.Properties.Time, c[0], c[1], c[2]})
	}
	return out, nil
}
