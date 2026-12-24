// Generates the next versioned migration from the ent schema (Atlas library, replay mode on an in-memory dev DB).
// Usage: go run ./cmd/diff <name> [goose|plain]
package main

import (
	"context"
	"fmt"
	"os"

	"entgo.io/ent/dialect"
	"entgo.io/ent/dialect/sql/schema"
	_ "github.com/mattn/go-sqlite3"

	"ariga.io/atlas/sql/sqltool"
	entmigrate "entmig/ent/migrate"
)

func main() {
	dir, err := sqltool.NewGooseDir("migrations")
	if err != nil {
		panic(err)
	}
	opts := []schema.MigrateOption{schema.WithDir(dir), schema.WithMigrationMode(schema.ModeReplay), schema.WithDialect(dialect.SQLite)}
	if os.Getenv("DROP") == "1" {
		opts = append(opts, schema.WithDropColumn(true), schema.WithDropIndex(true))
	}
	if err := entmigrate.NamedDiff(context.Background(), "sqlite://file?mode=memory&_fk=1", os.Args[1], opts...); err != nil {
		fmt.Println("diff error:", err)
		os.Exit(1)
	}
}
