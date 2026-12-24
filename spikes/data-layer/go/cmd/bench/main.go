// Go benchmark. Same operations and method as the TS bench.
//
//	bench seed <db> <cands>
//	bench latency <db> <cands> <rounds> <warmup> <out.json>   all candidates in one process, interleaved, rotated
//	bench conc <db> <cand> <callers> <pool|0> <getById|listRecent200> <total>
//	bench rss <db> <cand>
//	bench cold <db> <cand>
package main

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"dlgo/internal/candidates"
	"dlgo/internal/domain"
	"dlgo/internal/env"
)

const (
	nUsers, nHeavy, areasPer, nQuakes = 1000, 250, 20, 50000
)

type dataset struct {
	users, heavy, quakes []string
	t0                   int64
}

func hex24(r *rand.Rand) string {
	const h = "0123456789abcdef"
	b := make([]byte, 24)
	for i := range b {
		b[i] = h[r.Intn(16)]
	}
	return string(b)
}

func metaPath() string { return env.DataDir() + "/go-seed-meta.txt" }

func newDataset(t0 int64) dataset {
	r := rand.New(rand.NewSource(42))
	d := dataset{t0: t0}
	for i := 0; i < nUsers; i++ {
		d.users = append(d.users, hex24(r))
	}
	for i := 0; i < nQuakes; i++ {
		d.quakes = append(d.quakes, "us"+hex24(r)[:10])
	}
	d.heavy = d.users[:nHeavy]
	return d
}

func par(n, workers int, fn func(i int)) {
	var next int64 = -1
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				i := int(atomic.AddInt64(&next, 1))
				if i >= n {
					return
				}
				fn(i)
			}
		}()
	}
	wg.Wait()
}

func seed(ctx context.Context, dl *domain.Layer, d dataset) {
	r := rand.New(rand.NewSource(7))
	par(nUsers, 8, func(i int) {
		if _, err := dl.Users.Create(ctx, fmt.Sprintf("user%d@bench.io", i), d.users[i]); err != nil {
			panic(err)
		}
	})
	type ar struct{ a domain.WatchArea }
	var areas []domain.WatchArea
	for _, u := range d.heavy {
		for k := 0; k < areasPer; k++ {
			areas = append(areas, domain.WatchArea{UserID: u, Name: fmt.Sprintf("area-%d", k), Lat: r.Float64()*180 - 90, Lon: r.Float64()*360 - 180, RadiusKm: float64(50 + k), MinMagnitude: 2.5})
		}
	}
	par(len(areas), 8, func(i int) {
		if _, err := dl.Areas.Create(ctx, areas[i]); err != nil {
			panic(err)
		}
	})
	span := int64(10 * 24 * 3600 * 1000)
	qs := make([]domain.Quake, nQuakes)
	for i, id := range d.quakes {
		qs[i] = domain.Quake{ID: id, Mag: float64(r.Intn(81)) / 10, Place: "bench place", Time: time.UnixMilli(d.t0 - r.Int63n(span)), Lat: r.Float64()*180 - 90, Lon: r.Float64()*360 - 180}
	}
	par(nQuakes, 8, func(i int) {
		if err := dl.Quakes.Insert(ctx, qs[i]); err != nil {
			panic(err)
		}
	})
}

var ops = []string{"getById", "listAreas20", "insertQuake", "upsertQuake", "listRecent200", "txUserArea"}

type picker struct {
	r *rand.Rand
	d dataset
	n int
}

func (p *picker) next() map[string]func(ctx context.Context, dl *domain.Layer) error {
	uid := p.d.users[p.r.Intn(len(p.d.users))]
	hid := p.d.heavy[p.r.Intn(len(p.d.heavy))]
	qid := p.d.quakes[p.r.Intn(len(p.d.quakes))]
	p.n++
	n := p.n
	uniq := fmt.Sprintf("%d-%s", n, domain.NewID()[:8])
	return map[string]func(context.Context, *domain.Layer) error{
		"getById": func(ctx context.Context, dl *domain.Layer) error { _, err := dl.Users.GetByID(ctx, uid); return err },
		"listAreas20": func(ctx context.Context, dl *domain.Layer) error {
			_, err := dl.Areas.ListByUser(ctx, hid, 20)
			return err
		},
		"insertQuake": func(ctx context.Context, dl *domain.Layer) error {
			return dl.Quakes.Insert(ctx, domain.Quake{ID: "in" + uniq, Mag: 3, Place: "ins", Time: time.Now(), Lat: 1, Lon: 2})
		},
		"upsertQuake": func(ctx context.Context, dl *domain.Layer) error {
			return dl.Quakes.Upsert(ctx, domain.Quake{ID: qid, Mag: float64(1 + n%7), Place: "ups", Time: time.UnixMilli(p.d.t0 - int64(n%1000)*1000), Lat: 1, Lon: 2})
		},
		"listRecent200": func(ctx context.Context, dl *domain.Layer) error {
			_, err := dl.Quakes.ListRecent(ctx, time.Now().Add(-24*time.Hour), 2.5, 200)
			return err
		},
		"txUserArea": func(ctx context.Context, dl *domain.Layer) error {
			return dl.Tx(ctx, func(ctx context.Context, r domain.Repos) error {
				u, err := r.Users.Create(ctx, "tx-"+uniq+"@bench.io", "")
				if err != nil {
					return err
				}
				_, err = r.Areas.Create(ctx, domain.WatchArea{UserID: u.ID, Name: "tx", Lat: 1, Lon: 1, RadiusKm: 5, MinMagnitude: 3})
				return err
			})
		},
	}
}

func pct(s []float64, p float64) float64 {
	i := int(p * float64(len(s)))
	if i >= len(s) {
		i = len(s) - 1
	}
	return s[i]
}

func main() {
	ctx := context.Background()
	mode, db, candArg := os.Args[1], os.Args[2], os.Args[3]
	rest := os.Args[4:]
	names := strings.Split(candArg, ",")
	get := func(n string) domain.Candidate {
		c, ok := candidates.ByName(n)
		if !ok {
			panic("unknown candidate " + n)
		}
		return c
	}
	loadT0 := func() int64 {
		b, err := os.ReadFile(metaPath())
		if err != nil {
			return 0
		}
		v, _ := strconv.ParseInt(strings.TrimSpace(string(b)), 10, 64)
		return v
	}
	switch mode {
	case "seed":
		t0 := time.Now().UnixMilli()
		_ = os.WriteFile(metaPath(), []byte(strconv.FormatInt(t0, 10)), 0o644)
		d := newDataset(t0)
		for _, n := range names {
			s := time.Now()
			c := get(n)
			if err := c.Setup(ctx, db); err != nil {
				panic(err)
			}
			dl, err := c.Open(ctx, db, domain.OpenOpts{})
			if err != nil {
				panic(err)
			}
			seed(ctx, dl, d)
			dl.Close()
			fmt.Printf("seeded %s %s in %.1fs\n", n, db, time.Since(s).Seconds())
		}
	case "latency":
		rounds, _ := strconv.Atoi(rest[0])
		warm, _ := strconv.Atoi(rest[1])
		out := rest[2]
		d := newDataset(loadT0())
		layers := map[string]*domain.Layer{}
		samples := map[string]map[string][]float64{}
		for _, n := range names {
			dl, err := get(n).Open(ctx, db, domain.OpenOpts{})
			if err != nil {
				panic(err)
			}
			layers[n] = dl
			samples[n] = map[string][]float64{}
		}
		p := &picker{r: rand.New(rand.NewSource(time.Now().UnixNano() % 1e6)), d: d}
		for r := 0; r < warm+rounds; r++ {
			calls := p.next()
			for _, op := range ops {
				for k := range names {
					n := names[(k+r)%len(names)]
					t := time.Now()
					if err := calls[op](ctx, layers[n]); err != nil {
						panic(fmt.Sprintf("%s %s: %v", n, op, err))
					}
					if r >= warm {
						samples[n][op] = append(samples[n][op], float64(time.Since(t).Nanoseconds())/1000)
					}
				}
			}
		}
		for _, l := range layers {
			l.Close()
		}
		b, _ := json.Marshal(map[string]any{"db": db, "rounds": rounds, "warmup": warm, "samples": samples})
		_ = os.WriteFile(out, b, 0o644)
	case "conc":
		callers, _ := strconv.Atoi(rest[0])
		pool, _ := strconv.Atoi(rest[1])
		op := rest[2]
		total, _ := strconv.Atoi(rest[3])
		d := newDataset(loadT0())
		dl, err := get(names[0]).Open(ctx, db, domain.OpenOpts{Pool: pool})
		if err != nil {
			panic(err)
		}
		var mu sync.Mutex
		p := &picker{r: rand.New(rand.NewSource(99)), d: d}
		nextCall := func() func(context.Context, *domain.Layer) error { mu.Lock(); defer mu.Unlock(); return p.next()[op] }
		for i := 0; i < 300; i++ {
			_ = nextCall()(ctx, dl)
		}
		lat := make([]float64, 0, total)
		var left int64 = int64(total)
		var wg sync.WaitGroup
		t0 := time.Now()
		for c := 0; c < callers; c++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				local := []float64{}
				for atomic.AddInt64(&left, -1) >= 0 {
					call := nextCall()
					t := time.Now()
					if err := call(ctx, dl); err != nil {
						panic(err)
					}
					local = append(local, float64(time.Since(t).Nanoseconds())/1000)
				}
				mu.Lock()
				lat = append(lat, local...)
				mu.Unlock()
			}()
		}
		wg.Wait()
		secs := time.Since(t0).Seconds()
		sort.Float64s(lat)
		b, _ := json.Marshal(map[string]any{"db": db, "cand": names[0], "callers": callers, "pool": pool, "op": op, "n": len(lat), "p50": pct(lat, .5), "p95": pct(lat, .95), "p99": pct(lat, .99), "opsPerSec": float64(len(lat)) / secs})
		fmt.Println(string(b))
		dl.Close()
	case "rss":
		d := newDataset(loadT0())
		dl, err := get(names[0]).Open(ctx, db, domain.OpenOpts{})
		if err != nil {
			panic(err)
		}
		p := &picker{r: rand.New(rand.NewSource(5)), d: d}
		for r := 0; r < 250; r++ {
			c := p.next()
			for _, op := range ops {
				_ = c[op](ctx, dl)
			}
		}
		runtime.GC()
		rss := readRSS()
		var m runtime.MemStats
		runtime.ReadMemStats(&m)
		b, _ := json.Marshal(map[string]any{"db": db, "cand": names[0], "rssMB": rss, "heapAllocMB": float64(m.HeapAlloc) / 1048576})
		fmt.Println(string(b))
		dl.Close()
	case "cold":
		d := newDataset(loadT0())
		dl, err := get(names[0]).Open(ctx, db, domain.OpenOpts{})
		if err != nil {
			panic(err)
		}
		if _, err := dl.Users.GetByID(ctx, d.users[0]); err != nil {
			panic(err)
		}
		dl.Close()
	}
}
