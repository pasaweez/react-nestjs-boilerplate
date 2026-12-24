package bunrepo

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"dlgo/internal/domain"
	"dlgo/internal/env"
	"dlgo/internal/mongorepo"

	"github.com/mattn/go-sqlite3"
	"github.com/uptrace/bun"
	"github.com/uptrace/bun/dialect/pgdialect"
	"github.com/uptrace/bun/dialect/sqlitedialect"
	"github.com/uptrace/bun/driver/pgdriver"
)

const N = "bun"

func pgUnique(err error) bool {
	var e pgdriver.Error
	return errors.As(err, &e) && e.Field('C') == "23505"
}
func sqliteUnique(err error) bool {
	var e sqlite3.Error
	return errors.As(err, &e) && e.ExtendedCode == sqlite3.ErrConstraintUnique
}

func openPG() *bun.DB {
	return bun.NewDB(sql.OpenDB(pgdriver.NewConnector(pgdriver.WithDSN(env.PGURL(N)+"?sslmode=disable"))), pgdialect.New())
}
func openSQLite() (*bun.DB, error) {
	s, err := sql.Open("sqlite3", env.SQLiteDSN(N))
	if err != nil {
		return nil, err
	}
	return bun.NewDB(s, sqlitedialect.New()), nil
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
				d := openPG()
				defer d.Close()
				return createSchema(ctx, d)
			case "sqlite":
				env.RemoveSQLite(N)
				d, err := openSQLite()
				if err != nil {
					return err
				}
				defer d.Close()
				return createSchema(ctx, d)
			case "mongodb":
				return mongorepo.Setup(ctx, N)
			}
			return fmt.Errorf("unknown db %s", db)
		},
		Open: func(ctx context.Context, db string, o domain.OpenOpts) (*domain.Layer, error) {
			var d *bun.DB
			var uq func(error) bool
			switch db {
			case "postgres":
				d, uq = openPG(), pgUnique
			case "sqlite":
				var err error
				if d, err = openSQLite(); err != nil {
					return nil, err
				}
				uq = sqliteUnique
			case "mongodb":
				return mongorepo.Open(ctx, N, o)
			default:
				return nil, fmt.Errorf("unknown db %s", db)
			}
			if o.Pool > 0 {
				d.SetMaxOpenConns(o.Pool)
			}
			return layer(d, uq), nil
		},
	}
}
