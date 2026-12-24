package candidates

import (
	"dlgo/internal/bunrepo"
	"dlgo/internal/domain"
	"dlgo/internal/sqlcrepo"
)

func All() []domain.Candidate {
	return []domain.Candidate{
		bunrepo.Candidate(),
		sqlcrepo.Candidate(),
	}
}

func ByName(n string) (domain.Candidate, bool) {
	for _, c := range All() {
		if c.Name == n {
			return c, true
		}
	}
	return domain.Candidate{}, false
}
