// Does upper/db's SQLite adapter work with CGO_ENABLED=0? (a) default driver (mattn, cgo); (b) modernc.org/sqlite passed in through sqlite.New(*sql.DB).
package main

import (
	"database/sql"
	"fmt"
	"os"

	"github.com/upper/db/v4/adapter/sqlite"
	_ "modernc.org/sqlite"
)


func main() {
	p := os.TempDir() + "/upper-nocgo.db"
	s, err := sqlite.Open(sqlite.ConnectionURL{Database: p})
	fmt.Println("(a) default mattn driver, open:", err)
	if err == nil {
		_, err = s.SQL().Exec(`CREATE TABLE IF NOT EXISTS t (id TEXT)`)
		fmt.Println("(a) exec:", err)
	}
	raw, err := sql.Open("sqlite", "file:"+p+"?_pragma=foreign_keys(1)")
	fmt.Println("(b) modernc sql.Open:", err)
	s2, err := sqlite.New(raw)
	fmt.Println("(b) upper sqlite.New(modernc *sql.DB):", err)
	if err == nil {
		_, err = s2.SQL().Exec(`CREATE TABLE IF NOT EXISTS t2 (id TEXT)`)
		fmt.Println("(b) exec:", err)
		_, err = s2.SQL().Exec(`INSERT INTO t2 (id) VALUES ('x')`)
		fmt.Println("(b) insert:", err)
		var rows []struct{ ID string `db:"id"` }
		err = s2.Collection("t2").Find().All(&rows)
		fmt.Println("(b) find:", err, len(rows) > 0)
	}
}
