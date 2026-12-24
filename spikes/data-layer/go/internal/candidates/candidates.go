package candidates

import (
	"dlgo/internal/bunrepo"
	"dlgo/internal/domain"
	"dlgo/internal/entrepo"
	"dlgo/internal/gormrepo"
	"dlgo/internal/sqlcrepo"
	"dlgo/internal/upperrepo"
)

func All() []domain.Candidate {
	return []domain.Candidate{
		gormrepo.Candidate(),
		bunrepo.Candidate(),
		sqlcrepo.Candidate(),
		entrepo.Candidate(),
		upperrepo.Candidate(),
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
