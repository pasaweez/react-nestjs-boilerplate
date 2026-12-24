// Probe: what upper/db does for transactions on Mongo, and what a Mongo duplicate key looks like.
package main

import (
	"fmt"

	"dlgo/internal/env"

	"github.com/upper/db/v4"
	umongo "github.com/upper/db/v4/adapter/mongo"
)

func main() {
	s, err := umongo.Open(umongo.ConnectionURL{Host: env.MongoHost(), Database: "dl_probe_upper", Options: map[string]string{"replicaSet": "rs0"}})
	if err != nil {
		panic(err)
	}
	defer s.Close()
	err = s.Tx(func(tx db.Session) error { return nil })
	fmt.Printf("Tx() on mongo -> %v (is ErrNotSupportedByAdapter: %v)\n", err, err == db.ErrNotSupportedByAdapter)
}
