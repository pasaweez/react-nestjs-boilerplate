package main

import (
	"encoding/json"
	"os"
	"testing"
)

func load(b *testing.B, id string) (*WatchArea, []byte) {
	raw, _ := os.ReadFile("../cases.json")
	var cs []struct {
		ID      string          `json:"id"`
		Payload json.RawMessage `json:"payload"`
	}
	json.Unmarshal(raw, &cs)
	for _, c := range cs {
		if c.ID == id || (len(id) > 3 && len(c.ID) >= len(id) && c.ID[:len(id)] == id) {
			w, _ := decode(c.Payload)
			return w, c.Payload
		}
	}
	b.Fatal("case")
	return nil, nil
}

func BenchmarkPlaygroundValid(b *testing.B) { w, _ := load(b, "valid"); v := newPlayground(); b.ResetTimer(); for i := 0; i < b.N; i++ { v.Struct(w) } }
func BenchmarkOzzoValid(b *testing.B)       { w, _ := load(b, "valid"); b.ResetTimer(); for i := 0; i < b.N; i++ { w.Validate() } }
func BenchmarkPlaygroundTwoErrors(b *testing.B) {
	w, _ := load(b, "two errors"); v := newPlayground(); b.ResetTimer(); for i := 0; i < b.N; i++ { v.Struct(w) }
}
func BenchmarkOzzoTwoErrors(b *testing.B) { w, _ := load(b, "two errors"); b.ResetTimer(); for i := 0; i < b.N; i++ { w.Validate() } }
