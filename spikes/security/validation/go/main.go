package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"reflect"
	"regexp"
	"sort"
	"strings"

	"github.com/go-ozzo/ozzo-validation/v4"
	"github.com/go-ozzo/ozzo-validation/v4/is"
	"github.com/go-playground/validator/v10"
	"github.com/invopop/jsonschema"
)

type LatLon struct {
	Lat *float64 `json:"lat" validate:"required,gte=-90,lte=90"`
	Lon *float64 `json:"lon" validate:"required,gte=-180,lte=180"`
}
type Quiet struct {
	Start string `json:"start" validate:"required,hhmm"`
	End   string `json:"end" validate:"required,hhmm"`
}
type Schedule struct {
	QuietHours *Quiet `json:"quietHours" validate:"required"`
}
type Prefs struct {
	Units         string `json:"units" validate:"required,oneof=km mi"`
	Digest        string `json:"digest" validate:"required,oneof=off daily weekly"`
	NotifyEmail   *bool  `json:"notifyEmail" validate:"required"`
	NotifyWebhook *bool  `json:"notifyWebhook" validate:"required"`
}
type User struct {
	Email       string `json:"email" validate:"required,email"`
	DisplayName string `json:"displayName" validate:"required,min=2,max=40"`
	Locale      string `json:"locale" validate:"required,oneof=en th ja"`
	Prefs       *Prefs `json:"prefs" validate:"required"`
}
type WatchArea struct {
	Name            string    `json:"name" validate:"required,min=1,max=80"`
	Description     *string   `json:"description" validate:"omitempty,max=500"`
	Center          *LatLon   `json:"center" validate:"required"`
	RadiusKm        *float64  `json:"radiusKm" validate:"required,gte=1,lte=2000"`
	MinMagnitude    *float64  `json:"minMagnitude" validate:"required,gte=0,lte=10"`
	MaxMagnitude    *float64  `json:"maxMagnitude" validate:"omitempty,gte=0,lte=10"`
	DepthMaxKm      *int      `json:"depthMaxKm" validate:"omitempty,gte=0,lte=700"`
	Regions         []string  `json:"regions" validate:"required,max=10,dive,regexp_az2"`
	Tags            []string  `json:"tags" validate:"required,max=5,dive,min=1,max=24"`
	Active          *bool     `json:"active" validate:"required"`
	Severity        string    `json:"severity" validate:"required,oneof=minor moderate major"`
	CooldownMinutes *int      `json:"cooldownMinutes" validate:"required,gte=0,lte=1440"`
	WebhookURL      *string   `json:"webhookUrl" validate:"omitempty,url,startswith=https://"`
	Schedule        *Schedule `json:"schedule" validate:"required"`
	User            *User     `json:"user" validate:"required"`
}

var hhmm = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)
var az2 = regexp.MustCompile(`^[A-Z]{2}$`)

type Err struct{ Path, Code, Message string }

// ---- decoding shared by both libraries: strict JSON (unknown keys rejected), type errors carry a path
func decode(raw []byte) (*WatchArea, []Err) {
	var w WatchArea
	d := json.NewDecoder(bytes.NewReader(raw))
	d.DisallowUnknownFields()
	if err := d.Decode(&w); err != nil {
		var ute *json.UnmarshalTypeError
		if errors.As(err, &ute) {
			return nil, []Err{{ute.Field, "json_type", err.Error()}}
		}
		return nil, []Err{{"", "json_decode", err.Error()}} // unknown field: message holds only the key name, no path
	}
	return &w, nil
}

// ---- go-playground/validator
func newPlayground() *validator.Validate {
	v := validator.New(validator.WithRequiredStructEnabled())
	v.RegisterTagNameFunc(func(f reflect.StructField) string { return strings.SplitN(f.Tag.Get("json"), ",", 2)[0] })
	v.RegisterValidation("hhmm", func(fl validator.FieldLevel) bool { return hhmm.MatchString(fl.Field().String()) })
	v.RegisterValidation("regexp_az2", func(fl validator.FieldLevel) bool { return az2.MatchString(fl.Field().String()) })
	v.RegisterStructValidation(func(sl validator.StructLevel) {
		w := sl.Current().Interface().(WatchArea)
		if w.MaxMagnitude != nil && w.MinMagnitude != nil && *w.MaxMagnitude < *w.MinMagnitude {
			sl.ReportError(w.MaxMagnitude, "maxMagnitude", "MaxMagnitude", "gtefield_min", "")
		}
		if w.User != nil && w.User.Prefs != nil && w.User.Prefs.NotifyWebhook != nil && *w.User.Prefs.NotifyWebhook && w.WebhookURL == nil {
			sl.ReportError(w.WebhookURL, "webhookUrl", "WebhookURL", "required_with_notifyWebhook", "")
		}
	}, WatchArea{})
	return v
}

func pg(v *validator.Validate, raw []byte) []Err {
	w, errs := decode(raw)
	if errs != nil {
		return errs
	}
	if err := v.Struct(w); err != nil {
		var out []Err
		for _, fe := range err.(validator.ValidationErrors) {
			p := strings.TrimPrefix(fe.Namespace(), "WatchArea.")
			out = append(out, Err{p, fe.Tag(), fe.Error()})
		}
		return out
	}
	return nil
}

// ---- ozzo-validation: rules live in code, not tags
func (p LatLon) Validate() error {
	return validation.ValidateStruct(&p, validation.Field(&p.Lat, validation.NotNil, validation.Min(-90.0), validation.Max(90.0)), validation.Field(&p.Lon, validation.NotNil, validation.Min(-180.0), validation.Max(180.0)))
}
func (q Quiet) Validate() error {
	r := validation.Match(hhmm).Error("must be HH:MM")
	return validation.ValidateStruct(&q, validation.Field(&q.Start, validation.Required, r), validation.Field(&q.End, validation.Required, r))
}
func (s Schedule) Validate() error {
	return validation.ValidateStruct(&s, validation.Field(&s.QuietHours, validation.NotNil))
}
func (p Prefs) Validate() error {
	return validation.ValidateStruct(&p, validation.Field(&p.Units, validation.Required, validation.In("km", "mi")), validation.Field(&p.Digest, validation.Required, validation.In("off", "daily", "weekly")),
		validation.Field(&p.NotifyEmail, validation.NotNil), validation.Field(&p.NotifyWebhook, validation.NotNil))
}
func (u User) Validate() error {
	return validation.ValidateStruct(&u, validation.Field(&u.Email, validation.Required, is.EmailFormat), validation.Field(&u.DisplayName, validation.Required, validation.Length(2, 40)),
		validation.Field(&u.Locale, validation.Required, validation.In("en", "th", "ja")), validation.Field(&u.Prefs, validation.NotNil))
}
func (w WatchArea) Validate() error {
	httpsOnly := validation.Match(regexp.MustCompile(`^https://`)).Error("must be https")
	return validation.ValidateStruct(&w,
		validation.Field(&w.Name, validation.Required, validation.Length(1, 80)), validation.Field(&w.Description, validation.Length(0, 500)),
		validation.Field(&w.Center, validation.NotNil), validation.Field(&w.RadiusKm, validation.NotNil, validation.Min(1.0), validation.Max(2000.0)),
		validation.Field(&w.MinMagnitude, validation.NotNil, validation.Min(0.0), validation.Max(10.0)),
		validation.Field(&w.MaxMagnitude, validation.Min(0.0), validation.Max(10.0), validation.By(func(any) error {
			if w.MaxMagnitude != nil && w.MinMagnitude != nil && *w.MaxMagnitude < *w.MinMagnitude {
				return errors.New("must be >= minMagnitude")
			}
			return nil
		})),
		validation.Field(&w.DepthMaxKm, validation.Min(0), validation.Max(700)),
		validation.Field(&w.Regions, validation.NotNil, validation.Length(0, 10), validation.Each(validation.Match(az2))),
		validation.Field(&w.Tags, validation.NotNil, validation.Length(0, 5), validation.Each(validation.Required, validation.Length(1, 24))),
		validation.Field(&w.Active, validation.NotNil), validation.Field(&w.Severity, validation.Required, validation.In("minor", "moderate", "major")),
		validation.Field(&w.CooldownMinutes, validation.NotNil, validation.Min(0), validation.Max(1440)),
		validation.Field(&w.WebhookURL, is.URL, httpsOnly, validation.By(func(any) error {
			if w.User != nil && w.User.Prefs != nil && w.User.Prefs.NotifyWebhook != nil && *w.User.Prefs.NotifyWebhook && w.WebhookURL == nil {
				return errors.New("required when notifyWebhook")
			}
			return nil
		})),
		validation.Field(&w.Schedule, validation.NotNil), validation.Field(&w.User, validation.NotNil))
}

func flatten(prefix string, e error, out *[]Err) {
	switch t := e.(type) {
	case validation.Errors:
		keys := make([]string, 0, len(t))
		for k := range t {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			p := k
			if prefix != "" {
				if regexp.MustCompile(`^\d+$`).MatchString(k) {
					p = prefix + "[" + k + "]"
				} else {
					p = prefix + "." + k
				}
			}
			flatten(p, t[k], out)
		}
	case validation.ErrorObject:
		*out = append(*out, Err{prefix, t.Code(), t.Error()})
	default:
		*out = append(*out, Err{prefix, "", e.Error()})
	}
}

func oz(raw []byte) []Err {
	w, errs := decode(raw)
	if errs != nil {
		return errs
	}
	if err := w.Validate(); err != nil {
		var out []Err
		flatten("", err, &out)
		return out
	}
	return nil
}

// normalise validator namespace "regions[1]" and "user.prefs.units" are already dotted+indexed.
func main() {
	b, _ := os.ReadFile("../cases.json")
	var cases []struct {
		ID       string          `json:"id"`
		Payload  json.RawMessage `json:"payload"`
		Expected *string         `json:"expected"`
	}
	json.Unmarshal(b, &cases)
	v := newPlayground()
	impls := map[string]func([]byte) []Err{"go-playground/validator": func(r []byte) []Err { return pg(v, r) }, "ozzo-validation": oz}
	res := map[string]any{}
	for name, fn := range impls {
		hit, tot, vok, vtot := 0, 0, 0, 0
		var misses []string
		raw := map[string][]Err{}
		for _, c := range cases {
			errs := fn(c.Payload)
			if c.Expected == nil {
				vtot++
				if len(errs) == 0 {
					vok++
				} else {
					misses = append(misses, fmt.Sprintf("%s: wrongly rejected %+v", c.ID, errs[0]))
				}
				continue
			}
			tot++
			ok := false
			for _, e := range errs {
				if e.Path == *c.Expected || (*c.Expected == "" && len(errs) > 0) {
					ok = true
				}
			}
			if ok {
				hit++
			} else {
				paths := []string{}
				for _, e := range errs {
					paths = append(paths, e.Path)
				}
				misses = append(misses, fmt.Sprintf("%s: expected path %q, got %v", c.ID, *c.Expected, paths))
			}
			switch c.ID {
			case "regions[1] \"jpn\"", "cross: notifyWebhook without webhookUrl", "unknown key nested", "two errors (name + radiusKm)", "name wrong type":
				raw[c.ID] = errs
			}
		}
		sort.Strings(misses)
		res[name] = map[string]any{"path_hit": hit, "path_total": tot, "valid_ok": vok, "valid_total": vtot, "misses": misses, "raw": raw}
	}
	// JSON Schema: does invopop/jsonschema (reflection) pick up validate: tags?
	r := jsonschema.Reflector{DoNotReference: true}
	s := r.Reflect(&WatchArea{})
	sb, _ := json.MarshalIndent(s, "", " ")
	str := string(sb)
	res["jsonschema_from_validate_tags"] = map[string]any{"emitter": "github.com/invopop/jsonschema v0.14.0", "bytes": len(sb), "contains_maxLength": strings.Contains(str, "maxLength"), "contains_maximum": strings.Contains(str, "maximum"), "contains_enum": strings.Contains(str, "enum"), "contains_pattern": strings.Contains(str, "pattern")}
	os.WriteFile("../results/schemas/go-invopop-from-validate-tags.json", sb, 0o644)
	out, _ := json.MarshalIndent(res, "", " ")
	os.WriteFile("../results/validation-go.json", out, 0o644)
	fmt.Println(string(out))
}
