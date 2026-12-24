// Package sqlcrepo wraps the code sqlc generated (internal/sqlcrepo/sqlcpg and sqlcsqlite) behind the domain interfaces.
package sqlcrepo

import (
	"context"
	"database/sql"
	"fmt"
	"os"

	"dlgo/internal/domain"
	"dlgo/internal/env"
	"dlgo/internal/mongorepo"
	"dlgo/internal/sqlitedrv"

	"github.com/jackc/pgx/v5"
)

const N = "sqlc"

// Schema creation is plain SQL files (the same files sqlc reads), applied by the spike.
func applySchemaPG(ctx context.Context) error {
	b, err := os.ReadFile(schemaPath("schema.pg.sql"))
	if err != nil {
		return err
	}
	c, err := pgx.Connect(ctx, env.PGURL(N))
	if err != nil {
		return err
	}
	defer c.Close(ctx)
	_, err = c.Exec(ctx, string(b))
	return err
}
func applySchemaSQLite() error {
	b, err := os.ReadFile(schemaPath("schema.sqlite.sql"))
	if err != nil {
		return err
	}
	db, err := sql.Open(sqlitedrv.DriverName, env.SQLiteDSN(N))
	if err != nil {
		return err
	}
	defer db.Close()
	_, err = db.Exec(string(b))
	return err
}

func schemaPath(f string) string { return env.DataDir() + "/../drivers/sqlc/" + f }

func Candidate() domain.Candidate {
	return domain.Candidate{
		Name: N, Supports: []string{"postgres", "sqlite", "mongodb"},
		Setup: func(ctx context.Context, db string) error {
			switch db {
			case "postgres":
				if err := env.RecreatePG(ctx, N); err != nil {
					return err
				}
				return applySchemaPG(ctx)
			case "sqlite":
				env.RemoveSQLite(N)
				return applySchemaSQLite()
			case "mongodb":
				return mongorepo.Setup(ctx, N)
			}
			return fmt.Errorf("unknown db %s", db)
		},
		Open: func(ctx context.Context, db string, o domain.OpenOpts) (*domain.Layer, error) {
			switch db {
			case "postgres":
				return openPG(ctx, o)
			case "sqlite":
				return openSQLite(o)
			case "mongodb":
				return mongorepo.Open(ctx, N, o)
			}
			return nil, fmt.Errorf("unknown db %s", db)
		},
	}
}
