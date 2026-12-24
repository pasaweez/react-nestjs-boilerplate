package dlgo_test

// Run: go test -run 'TestContract' -v   (env CAND=gorm,bun  DB_TYPE=postgres,sqlite,mongodb to filter)
import (
	"os"
	"strings"
	"testing"

	"dlgo/internal/candidates"
	"dlgo/internal/contract"
)

func filter(env string) map[string]bool {
	v := os.Getenv(env)
	if v == "" {
		return nil
	}
	m := map[string]bool{}
	for _, s := range strings.Split(v, ",") {
		m[s] = true
	}
	return m
}

func TestContract(t *testing.T) {
	fc, fd := filter("CAND"), filter("DB_TYPE")
	for _, c := range candidates.All() {
		if fc != nil && !fc[c.Name] {
			continue
		}
		for _, db := range c.Supports {
			if fd != nil && !fd[db] {
				continue
			}
			t.Run(c.Name+"/"+db, func(t *testing.T) { contract.Run(t, c, db) })
		}
	}
}
