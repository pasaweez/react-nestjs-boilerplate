// Package contract is the ONE Go contract suite. Same assertions for every candidate and every DB.
package contract

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"dlgo/internal/domain"
)

func mkQuake(mag float64, t time.Time) domain.Quake {
	return domain.Quake{ID: "us" + domain.NewID()[:10], Mag: mag, Place: "10km N of Somewhere", Time: t.UTC().Truncate(time.Millisecond), Lat: 35.1, Lon: 139.2}
}

func Run(t *testing.T, c domain.Candidate, db string) {
	ctx := context.Background()
	if err := c.Setup(ctx, db); err != nil {
		t.Fatalf("setup: %v", err)
	}
	dl, err := c.Open(ctx, db, domain.OpenOpts{})
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	defer dl.Close()
	email := func(p string) string { return fmt.Sprintf("%s-%s@x.io", p, domain.NewID()) }

	t.Run("creates a user with a string id and createdAt", func(t *testing.T) {
		u, err := dl.Users.Create(ctx, email("a"), "")
		if err != nil || len(u.ID) != 24 || u.CreatedAt.IsZero() {
			t.Fatalf("create: %v %+v", err, u)
		}
		g, err := dl.Users.GetByID(ctx, u.ID)
		if err != nil || g == nil || g.Email != u.Email {
			t.Fatalf("get: %v %+v", err, g)
		}
		if n, err := dl.Users.GetByID(ctx, domain.NewID()); err != nil || n != nil {
			t.Fatalf("missing user: %v %v", err, n)
		}
	})
	t.Run("maps a unique email violation to ErrDuplicateEmail", func(t *testing.T) {
		e := email("dup")
		if _, err := dl.Users.Create(ctx, e, ""); err != nil {
			t.Fatal(err)
		}
		if _, err := dl.Users.Create(ctx, e, ""); !errors.Is(err, domain.ErrDuplicateEmail) {
			t.Fatalf("want ErrDuplicateEmail, got %v", err)
		}
	})
	t.Run("creates areas and lists them by user", func(t *testing.T) {
		u, _ := dl.Users.Create(ctx, email("b"), "")
		o, _ := dl.Users.Create(ctx, email("c"), "")
		for i := 0; i < 3; i++ {
			if _, err := dl.Areas.Create(ctx, domain.WatchArea{UserID: u.ID, Name: fmt.Sprintf("area%d", i), Lat: float64(1 + i), Lon: 2, RadiusKm: 50, MinMagnitude: 2.5}); err != nil {
				t.Fatal(err)
			}
		}
		if _, err := dl.Areas.Create(ctx, domain.WatchArea{UserID: o.ID, Name: "x"}); err != nil {
			t.Fatal(err)
		}
		l, err := dl.Areas.ListByUser(ctx, u.ID, 100)
		if err != nil || len(l) != 3 {
			t.Fatalf("list: %v %d", err, len(l))
		}
		for _, a := range l {
			if a.UserID != u.ID || len(a.ID) != 24 || a.RadiusKm != 50 {
				t.Fatalf("bad area %+v", a)
			}
		}
	})
	t.Run("upserts a quake by USGS id idempotently", func(t *testing.T) {
		q := mkQuake(3.1, time.Now().Add(-time.Hour))
		for i := 0; i < 2; i++ {
			if err := dl.Quakes.Upsert(ctx, q); err != nil {
				t.Fatal(err)
			}
		}
		q2 := q
		q2.Mag, q2.Place = 3.4, "changed"
		if err := dl.Quakes.Upsert(ctx, q2); err != nil {
			t.Fatal(err)
		}
		all, _ := dl.Quakes.ListRecent(ctx, time.Now().Add(-24*time.Hour), 0, 1000)
		n := 0
		for _, x := range all {
			if x.ID == q.ID {
				n++
				if x.Mag != 3.4 || x.Place != "changed" || !x.Time.Equal(q.Time) {
					t.Fatalf("bad %+v", x)
				}
			}
		}
		if n != 1 {
			t.Fatalf("want 1 got %d", n)
		}
	})
	t.Run("lists quakes in the last 24h with mag >= X newest first limited", func(t *testing.T) {
		base := time.Now()
		qs := []domain.Quake{mkQuake(5.5, base.Add(-1*time.Hour)), mkQuake(2.0, base.Add(-2*time.Hour)), mkQuake(6.2, base.Add(-3*time.Hour)), mkQuake(7.0, base.Add(-30*time.Hour))}
		for _, q := range qs {
			if err := dl.Quakes.Insert(ctx, q); err != nil {
				t.Fatal(err)
			}
		}
		got, err := dl.Quakes.ListRecent(ctx, base.Add(-24*time.Hour), 5.0, 1000)
		if err != nil {
			t.Fatal(err)
		}
		var ids []string
		for i, x := range got {
			if i > 0 && got[i-1].Time.Before(x.Time) {
				t.Fatal("not newest first")
			}
			if x.ID == qs[0].ID || x.ID == qs[1].ID || x.ID == qs[2].ID || x.ID == qs[3].ID {
				ids = append(ids, x.ID)
			}
		}
		if len(ids) != 2 || ids[0] != qs[0].ID || ids[1] != qs[2].ID {
			t.Fatalf("got %v", ids)
		}
		if l, _ := dl.Quakes.ListRecent(ctx, base.Add(-24*time.Hour), 0, 1); len(l) != 1 {
			t.Fatal("limit")
		}
	})
	t.Run("creates alerts for an area and lists them", func(t *testing.T) {
		u, _ := dl.Users.Create(ctx, email("al"), "")
		a, err := dl.Areas.Create(ctx, domain.WatchArea{UserID: u.ID, Name: "al", Lat: 1, Lon: 1, RadiusKm: 5, MinMagnitude: 3})
		if err != nil {
			t.Fatal(err)
		}
		q := mkQuake(6, time.Now())
		if err := dl.Quakes.Insert(ctx, q); err != nil {
			t.Fatal(err)
		}
		al, err := dl.Alerts.Create(ctx, domain.Alert{AreaID: a.ID, QuakeID: q.ID, SentAt: time.Now()})
		if err != nil {
			t.Fatal(err)
		}
		l, err := dl.Alerts.ListByArea(ctx, a.ID)
		if err != nil || len(l) != 1 || l[0].ID != al.ID || l[0].QuakeID != q.ID || l[0].AreaID != a.ID {
			t.Fatalf("list: %v %+v", err, l)
		}
	})
	t.Run("transaction commits user + area together", func(t *testing.T) {
		e := email("tx")
		var uid string
		err := dl.Tx(ctx, func(ctx context.Context, r domain.Repos) error {
			u, err := r.Users.Create(ctx, e, "")
			if err != nil {
				return err
			}
			uid = u.ID
			_, err = r.Areas.Create(ctx, domain.WatchArea{UserID: u.ID, Name: "tx", Lat: 1, Lon: 1, RadiusKm: 5, MinMagnitude: 3})
			return err
		})
		if err != nil {
			t.Fatal(err)
		}
		if u, _ := dl.Users.GetByID(ctx, uid); u == nil || u.Email != e {
			t.Fatal("user missing")
		}
		if l, _ := dl.Areas.ListByUser(ctx, uid, 10); len(l) != 1 {
			t.Fatal("area missing")
		}
	})
	t.Run("transaction rolls back user + area when fn errors", func(t *testing.T) {
		e, uid := email("rb"), domain.NewID()
		boom := errors.New("boom")
		err := dl.Tx(ctx, func(ctx context.Context, r domain.Repos) error {
			u, err := r.Users.Create(ctx, e, uid)
			if err != nil {
				return err
			}
			if _, err = r.Areas.Create(ctx, domain.WatchArea{UserID: u.ID, Name: "rb", Lat: 1, Lon: 1, RadiusKm: 5, MinMagnitude: 3}); err != nil {
				return err
			}
			return boom
		})
		if !errors.Is(err, boom) {
			t.Fatalf("want boom, got %v", err)
		}
		if u, _ := dl.Users.GetByID(ctx, uid); u != nil {
			t.Fatal("user not rolled back")
		}
		if l, _ := dl.Areas.ListByUser(ctx, uid, 10); len(l) != 0 {
			t.Fatal("area not rolled back")
		}
		if _, err := dl.Users.Create(ctx, e, ""); err != nil {
			t.Fatalf("email should be free: %v", err)
		}
	})
	t.Run("duplicate email inside a transaction is ErrDuplicateEmail", func(t *testing.T) {
		e := email("dt")
		if _, err := dl.Users.Create(ctx, e, ""); err != nil {
			t.Fatal(err)
		}
		err := dl.Tx(ctx, func(ctx context.Context, r domain.Repos) error {
			_, err := r.Users.Create(ctx, e, "")
			return err
		})
		if !errors.Is(err, domain.ErrDuplicateEmail) {
			t.Fatalf("got %v", err)
		}
	})
}
