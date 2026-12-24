package schema

import (
	"entgo.io/ent"
	"entgo.io/ent/schema/edge"
	"entgo.io/ent/schema/field"
	"entgo.io/ent/schema/index"
)

type User struct{ ent.Schema }

func (User) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.String("email").Unique().NotEmpty(),
		field.Int64("created_at"),
	}
}
func (User) Edges() []ent.Edge { return []ent.Edge{edge.To("areas", WatchArea.Type)} }

type WatchArea struct{ ent.Schema }

func (WatchArea) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.String("user_id"),
		field.String("name"),
		field.Float("lat"), field.Float("lon"),
		field.Float("radius_km"), field.Float("min_magnitude"),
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
		field.String("area_id"), field.String("quake_id"), field.Int64("sent_at"),
	}
}
func (Alert) Edges() []ent.Edge {
	return []ent.Edge{
		edge.From("area", WatchArea.Type).Ref("alerts").Field("area_id").Unique().Required(),
		edge.To("quake", Quake.Type).Field("quake_id").Unique().Required(),
	}
}
func (Alert) Indexes() []ent.Index { return []ent.Index{index.Fields("area_id")} }

type Quake struct{ ent.Schema }

func (Quake) Fields() []ent.Field {
	return []ent.Field{
		field.String("id").Immutable().NotEmpty(),
		field.Float("mag"), field.String("place"), field.Int64("time"),
		field.Float("lat"), field.Float("lon"),
	}
}
func (Quake) Indexes() []ent.Index {
	return []ent.Index{index.Fields("time"), index.Fields("mag")}
}
