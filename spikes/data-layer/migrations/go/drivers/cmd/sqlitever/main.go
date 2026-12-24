// Opens an in-memory DB with the selected driver, creates a table, inserts, reads back, prints sqlite_version(). Static-image smoke test.
package main

import (
	"database/sql"
	"fmt"
	"os"

	"dlgo/internal/sqlitedrv"
)

func main() {
	db, err := sql.Open(sqlitedrv.DriverName, "file::memory:?_pragma=foreign_keys(1)")
	if err != nil {
		fmt.Println("open error:", err)
		os.Exit(1)
	}
	var v string
	var n int
	if err = db.QueryRow("select sqlite_version()").Scan(&v); err == nil {
		_, err = db.Exec("create table t(id integer primary key, s text unique); insert into t(s) values('a'),('b')")
	}
	if err == nil {
		err = db.QueryRow("select count(*) from t").Scan(&n)
	}
	fmt.Printf("driver=%s sqlite=%s rows=%d err=%v unique_dup=%v\n", sqlitedrv.Name, v, n, err, func() bool { _, e := db.Exec("insert into t(s) values('a')"); return sqlitedrv.IsUnique(e) }())
}
