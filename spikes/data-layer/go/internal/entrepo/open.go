package entrepo

import (
	"context"
	"database/sql"
	"fmt"

	"dlgo/ent"
	"dlgo/internal/domain"
	"dlgo/internal/env"
	"dlgo/internal/mongorepo"

	"entgo.io/ent/dialect"
	entsql "entgo.io/ent/dialect/sql"
	_ "github.com/jackc/pgx/v5/stdlib"
	_ "github.com/mattn/go-sqlite3"
)

const N = "ent"

func client(db string, o domain.OpenOpts) (*ent.Client, error) {
	var s *sql.DB
	var err error
	var d string
	switch db {
	case "postgres":
		s, err = sql.Open("pgx", env.PGURL(N))
		d = dialect.Postgres
	case "sqlite":
		s, err = sql.Open("sqlite3", env.SQLiteDSN(N))
		d = dialect.SQLite
	default:
		return nil, fmt.Errorf("unknown db %s", db)
	}
	if err != nil {
		return nil, err
	}
	if o.Pool > 0 {
		s.SetMaxOpenConns(o.Pool)
	}
	return ent.NewClient(ent.Driver(entsql.OpenDB(d, s))), nil
}

func Candidate() domain.Candidate {
	return domain.Candidate{
		Name: N, Supports: []string{"postgres", "sqlite", "mongodb"},
		Setup: func(ctx context.Context, db string) error {
			switch db {
			case "postgres":
				if err := env.RecreatePG(ctx, N); err != nil {
					return err
				}
			case "sqlite":
				env.RemoveSQLite(N)
			case "mongodb":
				return mongorepo.Setup(ctx, N)
			}
			c, err := client(db, domain.OpenOpts{})
			if err != nil {
				return err
			}
			defer c.Close()
			return c.Schema.Create(ctx)
		},
		Open: func(ctx context.Context, db string, o domain.OpenOpts) (*domain.Layer, error) {
			if db == "mongodb" {
				return mongorepo.Open(ctx, N, o)
			}
			c, err := client(db, o)
			if err != nil {
				return nil, err
			}
			return layer(c), nil
		},
	}
}
