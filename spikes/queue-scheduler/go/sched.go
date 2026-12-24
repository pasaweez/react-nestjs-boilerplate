package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/go-co-op/gocron-redis-lock/v2"
	"github.com/go-co-op/gocron/v2"
	"github.com/hibiken/asynq"
	"github.com/redis/go-redis/v9"
	"github.com/robfig/cron/v3"
	"github.com/go-redsync/redsync/v4"
)

func tickWriter(cand, inst string) func() {
	db, err := sql.Open("sqlite", "file:"+os.Getenv("SDB")+"?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)")
	if err != nil {
		panic(err)
	}
	db.SetMaxOpenConns(1)
	db.Exec(`CREATE TABLE IF NOT EXISTS ticks(cand TEXT, inst TEXT, ts REAL)`)
	return func() { db.Exec("INSERT INTO ticks VALUES (?,?,?)", cand, inst, nowMs()) }
}

type redisElector struct {
	rc *redis.Client
	id string
}

// [elector:start] hand-written leader election for gocron: first instance to SET NX owns the key and renews it each tick
func (e redisElector) IsLeader(ctx context.Context) error {
	ok, _ := e.rc.SetNX(ctx, "leader:"+ns, e.id, 15*time.Second).Result()
	if ok {
		return nil
	}
	if v, _ := e.rc.Get(ctx, "leader:"+ns).Result(); v == e.id {
		e.rc.Expire(ctx, "leader:"+ns, 15*time.Second)
		return nil
	}
	return errors.New("not leader")
}

// [elector:end]

func schedMain(args []string) {
	cand, inst := args[0], args[1]
	rc := redis.NewClient(&redis.Options{Addr: redisAddr})
	ctx := context.Background()
	rec := tickWriter(cand, inst)
	fmt.Println("READY", cand, inst)
	switch cand {
	case "robfig-nolock":
		c := cron.New(cron.WithSeconds())
		c.AddFunc("*/10 * * * * *", rec)
		c.Start()
	case "robfig-lock":
		c := cron.New(cron.WithSeconds())
		c.AddFunc("*/10 * * * * *", func() {
			// [lock:start]
			if ok, _ := rc.SetNX(ctx, "lock:"+cand, inst, 9*time.Second).Result(); ok {
				rec()
			}
			// [lock:end]
		})
		c.Start()
	case "gocron-nolock", "gocron-locker-default", "gocron-locker-tries1", "gocron-elector":
		var opts []gocron.SchedulerOption
		switch cand {
		case "gocron-locker-default":
			l, err := redislock.NewRedisLocker(rc)
			if err != nil {
				panic(err)
			}
			opts = append(opts, gocron.WithDistributedLocker(l))
		case "gocron-locker-tries1":
			l, err := redislock.NewRedisLocker(rc, redsync.WithTries(1))
			if err != nil {
				panic(err)
			}
			opts = append(opts, gocron.WithDistributedLocker(l))
		case "gocron-elector":
			opts = append(opts, gocron.WithDistributedElector(redisElector{rc, inst}))
		}
		s, err := gocron.NewScheduler(opts...)
		if err != nil {
			panic(err)
		}
		if _, err := s.NewJob(gocron.CronJob("*/10 * * * * *", true), gocron.NewTask(rec), gocron.WithName("tick-"+cand)); err != nil {
			panic(err)
		}
		s.Start()
	case "asynq-plain", "asynq-unique":
		opt := asynq.RedisClientOpt{Addr: redisAddr, DB: 1}
		srv := asynq.NewServer(opt, asynq.Config{Concurrency: 1, LogLevel: asynq.ErrorLevel, Queues: map[string]int{cand: 1}})
		mux := asynq.NewServeMux()
		mux.HandleFunc("tick", func(ctx context.Context, t *asynq.Task) error { rec(); return nil })
		srv.Start(mux)
		sch := asynq.NewScheduler(opt, &asynq.SchedulerOpts{LogLevel: asynq.ErrorLevel})
		o := []asynq.Option{asynq.Queue(cand)}
		if cand == "asynq-unique" {
			o = append(o, asynq.Unique(9*time.Second)) // one line
		}
		if _, err := sch.Register("@every 10s", asynq.NewTask("tick", nil), o...); err != nil {
			panic(err)
		}
		sch.Start()
	default:
		panic("unknown " + cand)
	}
	select {}
}
