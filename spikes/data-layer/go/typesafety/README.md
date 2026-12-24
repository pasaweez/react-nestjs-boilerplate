Go type-safety probes (wrong column "emial"). Run from go/:

- ent:   edit internal/entrepo: `user.Emial("x")` -> compile error (generated predicate does not exist)
- sqlc:  add `-- name: Bad :one\nSELECT emial FROM users;` to sqlc/queries.sql, run `bin/sqlc generate` -> error at generate time
- gorm:  `db.Where("emial = ?", "x").Find(&rows)` compiles; fails at runtime
- bun:   `NewSelect().Where("emial = ?", "x")` compiles; fails at runtime

Outputs are recorded in docs/research/data-layer.md (section Type safety). Script: typesafety/run.sh
