package schema

import (
	"time"

	"entgo.io/ent"
	"entgo.io/ent/dialect/entsql"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

var _ = entsql.Annotation{}
var _ = time.Now

type User struct{ ent.Schema }

func (User) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.String("email").Unique().NotEmpty(),
		field.Time("created_at"),
	}
}
func (User) Edges() []ent.Edge { return []ent.Edge{edge.To("areas", WatchArea.Type)} }

type WatchArea struct{ ent.Schema }

func (WatchArea) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.String("user_id"),
		field.String("label"),
		field.Float("lat"), field.Float("lon"),
		field.Float("radius_km").Default(50),
	}
}
func (WatchArea) Edges() []ent.Edge {
	return []ent.Edge{edge.From("user", User.Type).Ref("areas").Field("user_id").Unique().Required(), edge.To("alerts", Alert.Type)}
}
func (WatchArea) Indexes() []ent.Index { return []ent.Index{index.Fields("user_id")} }

type Alert struct{ ent.Schema }

func (Alert) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.String("area_id"), field.String("quake_id"),
		field.Time("sent_at").Default(time.Now).Annotations(entsql.Default("CURRENT_TIMESTAMP")),
	}
}
func (Alert) Edges() []ent.Edge {
	return []ent.Edge{edge.From("area", WatchArea.Type).Ref("alerts").Field("area_id").Unique().Required()}
}
func (Alert) Indexes() []ent.Index { return []ent.Index{index.Fields("area_id")} }

type Quake struct{ ent.Schema }

func (Quake) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.Float("mag"), field.String("place"), field.Time("time"),
		field.Float("lat"), field.Float("lon"),
		field.Float("depth_km").Optional().Nillable(),
	}
}
func (Quake) Indexes() []ent.Index {
	return []ent.Index{index.Fields("time"), index.Fields("mag")}
}
