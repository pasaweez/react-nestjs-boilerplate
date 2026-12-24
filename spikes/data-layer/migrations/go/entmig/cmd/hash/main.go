// Recomputes atlas.sum after a hand edit (what `atlas migrate hash` does; the Atlas CLI is not used here).
package main

import (
	"ariga.io/atlas/sql/migrate"
	"ariga.io/atlas/sql/sqltool"
)

func main() {
	dir, err := sqltool.NewGooseDir("migrations")
	if err != nil {
		panic(err)
	}
	files, err := dir.Files()
	if err != nil {
		panic(err)
	}
	sum, err := migrate.NewHashFile(files)
	if err != nil {
		panic(err)
	}
	if err := migrate.WriteSumFile(dir, sum); err != nil {
		panic(err)
	}
}
