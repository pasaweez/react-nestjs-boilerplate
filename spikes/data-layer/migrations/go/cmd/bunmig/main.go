// bun v1.3.0 migrator over a directory of .up.sql/.down.sql files. Usage: bunmig <dir> up|down|status
package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"

	_ "github.com/mattn/go-sqlite3"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/sqlitedialect"
	"github.com/uptrace/bun/migrate"
)

func main() {
	ctx := context.Background()
	sqldb, err := sql.Open("sqlite3", "file:mig.sqlite?_foreign_keys=1")
	if err != nil {
		panic(err)
	}
	sqldb.SetMaxOpenConns(1)
	db := bun.NewDB(sqldb, sqlitedialect.New())
	ms := migrate.NewMigrations()
	if err := ms.Discover(os.DirFS(os.Args[1])); err != nil {
		panic(err)
	}
	m := migrate.NewMigrator(db, ms)
	if err := m.Init(ctx); err != nil {
		panic(err)
	}
	switch os.Args[2] {
	case "up":
		g, err := m.Migrate(ctx)
		fmt.Printf("migrate: group=%v err=%v\n", g, err)
	case "down":
		g, err := m.Rollback(ctx)
		fmt.Printf("rollback: group=%v err=%v\n", g, err)
	case "status":
		s, err := m.MigrationsWithStatus(ctx)
		fmt.Println(s, err)
	}
}
