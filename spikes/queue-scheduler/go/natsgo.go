package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"time"

	"github.com/nats-io/nats.go"
	"github.com/nats-io/nats.go/jetstream"
)

func natsMain(cmd string) {
	nc, err := nats.Connect(natsURL)
	if err != nil {
		panic(err)
	}
	js, _ := jetstream.New(nc)
	ctx := context.Background()
	subj := ns + ".jobs"
	ensure := func(sc jetstream.StreamConfig, cc jetstream.ConsumerConfig) jetstream.Consumer {
		sc.Name, sc.Subjects = ns, []string{ns + ".>"}
		if _, err := js.CreateOrUpdateStream(ctx, sc); err != nil {
			panic(err)
		}
		cc.Durable, cc.AckPolicy, cc.FilterSubject = "w", jetstream.AckExplicitPolicy, subj
		c, err := js.CreateOrUpdateConsumer(ctx, ns, cc)
		if err != nil {
			panic(err)
		}
		return c
	}
	switch cmd {
	case "worker":
		h := makeHandler()
		c := ensure(jetstream.StreamConfig{}, jetstream.ConsumerConfig{})
		cc, _ := c.Consume(func(m jetstream.Msg) {
			var j Job
			json.Unmarshal(m.Data(), &j)
			h(j)
			m.Ack()
		}, jetstream.PullMaxMessages(1))
		_ = cc
		fmt.Println("READY")
		select {}
	case "producer":
		ensure(jetstream.StreamConfig{}, jetstream.ConsumerConfig{})
		produce(func(j Job) error {
			b, _ := json.Marshal(j)
			_, err := js.Publish(ctx, subj, b)
			return err
		})
	case "retry":
		t0 := nowMs()
		var times []float64
		// [retry:start]
		c := ensure(jetstream.StreamConfig{}, jetstream.ConsumerConfig{
			MaxDeliver: 4, BackOff: []time.Duration{time.Second, 2 * time.Second, 4 * time.Second},
		})
		// [retry:end]
		advisories := 0
		// [dlq:start] no built-in DLQ: server publishes an advisory after max deliveries; we republish
		nc.Subscribe("$JS.EVENT.ADVISORY.CONSUMER.MAX_DELIVERIES."+ns+".w", func(*nats.Msg) {
			advisories++
			js.Publish(ctx, ns+".dlq", []byte("{}"))
		})
		// [dlq:end]
		c.Consume(func(m jetstream.Msg) { times = append(times, nowMs()-t0) }, jetstream.PullMaxMessages(1)) // never ack = failure
		js.Publish(ctx, subj, []byte(`{"id":"r1"}`))
		time.Sleep(14 * time.Second)
		out, _ := json.Marshal(map[string]any{"attemptsAtMs": times, "advisoryCount": advisories})
		fmt.Println(string(out))
	case "delay":
		t0 := nowMs()
		c := ensure(jetstream.StreamConfig{AllowMsgSchedules: true, AllowMsgTTL: true}, jetstream.ConsumerConfig{})
		var runs []float64
		c.Consume(func(m jetstream.Msg) { runs = append(runs, nowMs()-t0); m.Ack() }, jetstream.PullMaxMessages(1))
		// [delay:start]
		m := nats.NewMsg(ns + ".sched.d1")
		m.Data = []byte("x")
		m.Header.Set("Nats-Schedule", "@at "+time.Now().Add(30*time.Second).UTC().Format(time.RFC3339))
		m.Header.Set("Nats-Schedule-Target", subj)
		m.Header.Set("Nats-Schedule-TTL", "5m")
		_, e1 := js.PublishMsg(ctx, m)
		// [delay:end]
		// [dedup:start]
		mk := func() *nats.Msg { x := nats.NewMsg(ns + ".dedup"); x.Data = []byte("x"); return x }
		a, _ := js.PublishMsg(ctx, mk(), jetstream.WithMsgID("d1"))
		b, _ := js.PublishMsg(ctx, mk(), jetstream.WithMsgID("d1"))
		// [dedup:end]
		time.Sleep(34 * time.Second)
		out, _ := json.Marshal(map[string]any{"scheduleErr": fmt.Sprint(e1), "dedupFirstDuplicate": a.Duplicate, "dedupSecondDuplicate": b.Duplicate, "runsAtMs": runs})
		fmt.Println(string(out))
	}
	os.Exit(0)
}
