package gormrepo

import (
	"context"
	"fmt"

	"dlgo/internal/domain"
	"dlgo/internal/env"
	"dlgo/internal/mongorepo"

	"gorm.io/driver/postgres"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

const N = "gorm"

var cfg = &gorm.Config{TranslateError: true, Logger: logger.Discard}

func Candidate() domain.Candidate {
	return domain.Candidate{
		Name: N, Supports: []string{"postgres", "sqlite", "mongodb"},
		Setup: func(ctx context.Context, db string) error {
			switch db {
			case "postgres":
				if err := env.RecreatePG(ctx, N); err != nil {
					return err
				}
				g, err := gorm.Open(postgres.Open(env.PGURL(N)), cfg)
				if err != nil {
					return err
				}
				if err := g.AutoMigrate(Models()...); err != nil {
					return err
				}
				s, _ := g.DB()
				return s.Close()
			case "sqlite":
				env.RemoveSQLite(N)
				g, err := gorm.Open(sqlite.Open(env.SQLiteDSN(N)), cfg)
				if err != nil {
					return err
				}
				if err := g.AutoMigrate(Models()...); err != nil {
					return err
				}
				s, _ := g.DB()
				return s.Close()
			case "mongodb":
				return mongorepo.Setup(ctx, N)
			}
			return fmt.Errorf("unknown db %s", db)
		},
		Open: func(ctx context.Context, db string, o domain.OpenOpts) (*domain.Layer, error) {
			var g *gorm.DB
			var err error
			switch db {
			case "postgres":
				g, err = gorm.Open(postgres.Open(env.PGURL(N)), cfg)
			case "sqlite":
				g, err = gorm.Open(sqlite.Open(env.SQLiteDSN(N)), cfg)
			case "mongodb":
				return mongorepo.Open(ctx, N, o)
			default:
				return nil, fmt.Errorf("unknown db %s", db)
			}
			if err != nil {
				return nil, err
			}
			s, _ := g.DB()
			if o.Pool > 0 {
				s.SetMaxOpenConns(o.Pool)
			}
			return layer(g, s.Close), nil
		},
	}
}
