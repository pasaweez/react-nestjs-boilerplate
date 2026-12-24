// Quake Watch API contract subset, Go swaggo (comment annotations) on net/http.
// Generate: see README.md (swag init, v1 = Swagger 2.0; v2 rc6 with --v3.1 = OpenAPI 3.1).
package main

import (
	"encoding/json"
	"net/http"
	"os"
	"strconv"
	"sync"
)

// Quake is one earthquake.
type Quake struct {
	ID    string  `json:"id"`
	Mag   float64 `json:"mag"`
	Place string  `json:"place"`
	Time  int64   `json:"time"`
	Lat   float64 `json:"lat"`
	Lon   float64 `json:"lon"`
}

// AreaInput is the body of POST /me/areas.
type AreaInput struct {
	Name         string  `json:"name" validate:"required,min=1,max=80" minLength:"1" maxLength:"80"`
	Lat          float64 `json:"lat" validate:"required,min=-90,max=90" minimum:"-90" maximum:"90"`
	Lon          float64 `json:"lon" validate:"required,min=-180,max=180" minimum:"-180" maximum:"180"`
	RadiusKm     float64 `json:"radiusKm" validate:"required,min=1,max=500" minimum:"1" maximum:"500"`
	MinMagnitude float64 `json:"minMagnitude" validate:"min=0,max=10" minimum:"0" maximum:"10"`
}

// Area is a saved watch area.
type Area struct {
	ID int64 `json:"id"`
	AreaInput
}

// ErrorBody is a plain error.
type ErrorBody struct {
	Error string `json:"error"`
}

// FieldError is one validation failure.
type FieldError struct {
	Field   string `json:"field"`
	Message string `json:"message"`
}

// ValidationError lists validation failures.
type ValidationError struct {
	Errors []FieldError `json:"errors"`
}

var (
	mu     sync.Mutex
	areas  = []Area{}
	quakes = []Quake{{ID: "q1", Mag: 5.4, Place: "Tokyo", Time: 1766100000000, Lat: 35.7, Lon: 139.8}}
)

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}

// ListQuakes godoc
//
//	@Summary		List recent quakes
//	@Description	Up to 50 recent quakes, optionally filtered by minimum magnitude.
//	@Tags			quakes
//	@ID				list-quakes
//	@Produce		json
//	@Param			minMag	query		number	false	"minimum magnitude"	minimum(0)	maximum(10)
//	@Success		200		{array}		Quake
//	@Router			/public/quakes [get]
func listQuakes(w http.ResponseWriter, r *http.Request) {
	min, _ := strconv.ParseFloat(r.URL.Query().Get("minMag"), 64)
	out := []Quake{}
	for _, q := range quakes {
		if q.Mag >= min {
			out = append(out, q)
		}
	}
	writeJSON(w, 200, out)
}

// ListAreas godoc
//
//	@Summary		List my watch areas
//	@Description	Watch areas of the signed-in user.
//	@Tags			areas
//	@ID				list-areas
//	@Security		BearerAuth
//	@Produce		json
//	@Success		200	{array}		Area
//	@Failure		401	{object}	ErrorBody
//	@Router			/me/areas [get]
func listAreas(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Authorization") != "Bearer demo" {
		writeJSON(w, 401, ErrorBody{"unauthorized"})
		return
	}
	writeJSON(w, 200, areas)
}

// AddArea godoc
//
//	@Summary		Add a watch area
//	@Description	Creates a watch area. Alerts fire for quakes inside it.
//	@Tags			areas
//	@ID				add-area
//	@Security		BearerAuth
//	@Accept			json
//	@Produce		json
//	@Param			body	body		AreaInput	true	"area"
//	@Success		201		{object}	Area
//	@Failure		400		{object}	ValidationError
//	@Failure		401		{object}	ErrorBody
//	@Router			/me/areas [post]
func addArea(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("Authorization") != "Bearer demo" {
		writeJSON(w, 401, ErrorBody{"unauthorized"})
		return
	}
	var in AreaInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeJSON(w, 400, ValidationError{[]FieldError{{"body", err.Error()}}})
		return
	}
	mu.Lock()
	defer mu.Unlock()
	a := Area{ID: int64(len(areas) + 1), AreaInput: in}
	areas = append(areas, a)
	writeJSON(w, 201, a)
}

// @title						Quake Watch API
// @version					0.1.0
// @description					Quake feed and watch areas.
// @contact.name					Quake Watch maintainers
// @contact.url					https://example.com/contact
// @tag.name						quakes
// @tag.description				Public quake data
// @tag.name						areas
// @tag.description				Watch areas
// @host							127.0.0.1:56414
// @schemes						http
// @securityDefinitions.apikey	BearerAuth
// @in							header
// @name						Authorization
// @description				Type "Bearer" then a space and the JWT.
func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /public/quakes", listQuakes)
	mux.HandleFunc("GET /me/areas", listAreas)
	mux.HandleFunc("POST /me/areas", addArea)
	port := os.Getenv("PORT")
	if port == "" {
		port = "56414"
	}
	http.ListenAndServe("127.0.0.1:"+port, mux)
}
