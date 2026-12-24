//go:build !modernc && !ncruces

// Package sqlitedrv picks the SQLite driver at build time: default mattn/go-sqlite3 (cgo), -tags modernc, -tags ncruces.
package sqlitedrv

import (
	"errors"

	"github.com/mattn/go-sqlite3"
)

const Name = "mattn/go-sqlite3"
const DriverName = "sqlite3"

func DSN(path string) string {
	return "file:" + path + "?_journal_mode=WAL&_synchronous=NORMAL&_foreign_keys=on&_busy_timeout=5000"
}
func IsUnique(err error) bool {
	var e sqlite3.Error
	return errors.As(err, &e) && e.ExtendedCode == sqlite3.ErrConstraintUnique
}
