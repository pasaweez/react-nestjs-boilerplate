package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/hibiken/asynq"
)

func asynqMain(cmd string) {
	opt := asynq.RedisClientOpt{Addr: redisAddr}
	switch cmd {
	case "worker":
		h := makeHandler()
		srv := asynq.NewServer(opt, asynq.Config{Concurrency: 1, LogLevel: asynq.ErrorLevel})
		mux := asynq.NewServeMux()
		mux.HandleFunc("j", func(ctx context.Context, t *asynq.Task) error {
			var j Job
			json.Unmarshal(t.Payload(), &j)
			h(j)
			return nil
		})
		if err := srv.Start(mux); err != nil {
			panic(err)
		}
		time.Sleep(500 * time.Millisecond)
		fmt.Println("READY")
		select {}
	case "producer":
		c := asynq.NewClient(opt)
		produce(func(j Job) error {
			b, _ := json.Marshal(j)
			_, err := c.Enqueue(asynq.NewTask("j", b))
			return err
		})
	case "retry":
		t0 := nowMs()
		var times []float64
		// [retry:start]
		srv := asynq.NewServer(opt, asynq.Config{
			Concurrency: 1, LogLevel: asynq.ErrorLevel,
			RetryDelayFunc: func(n int, _ error, _ *asynq.Task) time.Duration { return time.Second << n }, // 1s, 2s, 4s
		})
		mux := asynq.NewServeMux()
		mux.HandleFunc("j", func(ctx context.Context, t *asynq.Task) error {
			times = append(times, nowMs()-t0)
			return errors.New("boom")
		})
		srv.Start(mux)
		c := asynq.NewClient(opt)
		c.Enqueue(asynq.NewTask("j", []byte(`{"id":"r1"}`)), asynq.MaxRetry(3)) // exhausted -> archived (built-in dead set)
		// [retry:end]
		time.Sleep(20 * time.Second)
		info, _ := asynq.NewInspector(opt).GetQueueInfo("default")
		out, _ := json.Marshal(map[string]any{"attemptsAtMs": times, "archived": info.Archived, "retry": info.Retry})
		fmt.Println(string(out))
	case "delay":
		t0 := nowMs()
		var runs []float64
		srv := asynq.NewServer(opt, asynq.Config{Concurrency: 1, LogLevel: asynq.ErrorLevel})
		mux := asynq.NewServeMux()
		mux.HandleFunc("j", func(ctx context.Context, t *asynq.Task) error { runs = append(runs, nowMs()-t0); return nil })
		srv.Start(mux)
		c := asynq.NewClient(opt)
		// [delay:start]
		_, e1 := c.Enqueue(asynq.NewTask("j", []byte(`{"id":"d1"}`)), asynq.ProcessIn(30*time.Second), asynq.TaskID("d1"))
		// [delay:end]
		// [dedup:start]
		_, e2 := c.Enqueue(asynq.NewTask("j", []byte(`{"id":"d1"}`)), asynq.ProcessIn(30*time.Second), asynq.TaskID("d1")) // ErrTaskIDConflict
		_, u1 := c.Enqueue(asynq.NewTask("j", []byte(`{"id":"u"}`)), asynq.Unique(time.Minute))
		_, u2 := c.Enqueue(asynq.NewTask("j", []byte(`{"id":"u"}`)), asynq.Unique(time.Minute)) // ErrDuplicateTask
		// [dedup:end]
		time.Sleep(38 * time.Second)
		out, _ := json.Marshal(map[string]any{"first": fmt.Sprint(e1), "secondTaskID": fmt.Sprint(e2), "uniqueFirst": fmt.Sprint(u1), "uniqueSecond": fmt.Sprint(u2), "runsAtMs": runs})
		fmt.Println(string(out))
	}
	os.Exit(0)
}
