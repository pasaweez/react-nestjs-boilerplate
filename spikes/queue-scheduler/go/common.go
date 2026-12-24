package main

// Shared contract for every Go queue candidate. See ../bench/README.md.

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	_ "modernc.org/sqlite"
)

type Job struct {
	ID string  `json:"id"`
	T  float64 `json:"t"`
	P  string  `json:"p"`
}

func env(k, d string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return d
}

var (
	redisAddr = env("REDIS_ADDR", "127.0.0.1:56800")
	natsURL   = env("NATS_URL", "nats://127.0.0.1:56801")
	ns        = env("NS", "bench")
	pad       = strings.Repeat("x", 50)
)

func nowMs() float64 { return float64(time.Now().UnixNano()) / 1e6 }

func newJob(id string) Job { return Job{ID: id, T: nowMs(), P: pad} }

func ids() []string {
	var out []string
	if os.Getenv("MODE") == "kill" {
		out = append(out, "k-marker")
		for i := 0; i < 10; i++ {
			out = append(out, fmt.Sprintf("k%d", i))
		}
		return out
	}
	n := 10000
	fmt.Sscan(env("N", "10000"), &n)
	for i := 0; i < n; i++ {
		out = append(out, fmt.Sprintf("b%d", i))
	}
	return out
}

func openDB() *sql.DB {
	db, err := sql.Open("sqlite", "file:"+os.Getenv("DB")+"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)")
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	for i := 0; i < 20; i++ { // two workers start together: retry while the other holds the schema lock
		_, err = db.Exec(`CREATE TABLE IF NOT EXISTS attempts(job_id TEXT, pid INT, ts REAL);
	CREATE TABLE IF NOT EXISTS completions(job_id TEXT, pid INT, ts REAL);
	CREATE TABLE IF NOT EXISTS done(job_id TEXT PRIMARY KEY);`)
		if err == nil {
			return db
		}
		time.Sleep(100 * time.Millisecond)
	}
	panic(err)
}

// makeHandler: MODE=bench records latency in memory; MODE=kill uses SQLite.
func makeHandler() func(Job) {
	if env("MODE", "bench") == "bench" {
		var mu sync.Mutex
		lat := []float64{}
		minEnq, maxDone, n, last := 1e18, 0.0, 0, 0
		go func() {
			for range time.Tick(100 * time.Millisecond) {
				mu.Lock()
				if n != last {
					last = n
					fmt.Println("C", n)
				}
				mu.Unlock()
			}
		}()
		ch := make(chan os.Signal, 1)
		signal.Notify(ch, syscall.SIGTERM)
		go func() {
			<-ch
			mu.Lock()
			b, _ := json.Marshal(map[string]any{"n": n, "lat": lat, "maxDone": maxDone, "minEnq": minEnq})
			os.WriteFile(os.Getenv("OUT"), b, 0o644)
			os.Exit(0)
		}()
		return func(j Job) {
			d := nowMs()
			mu.Lock()
			lat = append(lat, d-j.T)
			n++
			if d > maxDone {
				maxDone = d
			}
			if j.T < minEnq {
				minEnq = j.T
			}
			mu.Unlock()
		}
	}
	db := openDB()
	pid := os.Getpid()
	return func(j Job) {
		var prior int
		db.QueryRow("SELECT count(*) FROM attempts WHERE job_id=?", j.ID).Scan(&prior)
		db.Exec("INSERT INTO attempts VALUES (?,?,?)", j.ID, pid, float64(time.Now().UnixMilli()))
		if j.ID == "k-marker" && prior == 0 {
			time.Sleep(5 * time.Second) // kill window
		}
		db.Exec("INSERT INTO completions VALUES (?,?,?)", j.ID, pid, float64(time.Now().UnixMilli()))
		db.Exec("INSERT OR IGNORE INTO done VALUES (?)", j.ID)
	}
}

// produce uses the normal single-enqueue API with at most 100 publishes in flight.
func produce(enq func(Job) error) {
	list := ids()
	var mu sync.Mutex
	i := 0
	var wg sync.WaitGroup
	t0 := nowMs()
	for w := 0; w < 100; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for {
				mu.Lock()
				if i >= len(list) {
					mu.Unlock()
					return
				}
				id := list[i]
				i++
				mu.Unlock()
				if err := enq(newJob(id)); err != nil {
					fmt.Fprintln(os.Stderr, "enqueue error:", err)
					os.Exit(1)
				}
			}
		}()
	}
	wg.Wait()
	fmt.Println("ENQ_DONE", nowMs()-t0)
}
