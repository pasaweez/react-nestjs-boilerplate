package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/ThreeDotsLabs/watermill"
	"github.com/ThreeDotsLabs/watermill-redisstream/pkg/redisstream"
	"github.com/ThreeDotsLabs/watermill/components/delay"
	"github.com/ThreeDotsLabs/watermill/message"
	"github.com/ThreeDotsLabs/watermill/message/router/middleware"
	"github.com/redis/go-redis/v9"
)

func wmMain(cmd string) {
	logger := watermill.NopLogger{}
	rc := redis.NewClient(&redis.Options{Addr: redisAddr})
	topic := ns + ".jobs"
	pub, err := redisstream.NewPublisher(redisstream.PublisherConfig{Client: rc}, logger)
	if err != nil {
		panic(err)
	}
	newSub := func() *redisstream.Subscriber {
		s, err := redisstream.NewSubscriber(redisstream.SubscriberConfig{
			Client: rc, Consumer: fmt.Sprintf("c-%d", os.Getpid()), ConsumerGroup: "g",
		}, logger)
		if err != nil {
			panic(err)
		}
		return s
	}
	ctx := context.Background()
	switch cmd {
	case "worker":
		h := makeHandler()
		msgs, err := newSub().Subscribe(ctx, topic)
		if err != nil {
			panic(err)
		}
		time.Sleep(500 * time.Millisecond)
		fmt.Println("READY")
		for m := range msgs {
			var j Job
			json.Unmarshal(m.Payload, &j)
			h(j)
			m.Ack()
		}
	case "producer":
		produce(func(j Job) error {
			b, _ := json.Marshal(j)
			return pub.Publish(topic, message.NewMessage(watermill.NewUUID(), b))
		})
	case "retry":
		t0 := nowMs()
		var times []float64
		// [retry:start]
		router, _ := message.NewRouter(message.RouterConfig{}, logger)
		poison, _ := middleware.PoisonQueue(pub, ns+".dlq") // dead letter topic
		retry := middleware.Retry{MaxRetries: 3, InitialInterval: time.Second, Multiplier: 2, MaxInterval: time.Minute}
		router.AddMiddleware(poison, retry.Middleware)
		router.AddConsumerHandler("h", topic, newSub(), func(m *message.Message) error {
			times = append(times, nowMs()-t0)
			return errors.New("boom")
		})
		// [retry:end]
		go router.Run(ctx)
		<-router.Running()
		pub.Publish(topic, message.NewMessage(watermill.NewUUID(), []byte(`{"id":"r1"}`)))
		dlq, _ := newSub().Subscribe(ctx, ns+".dlq")
		got := 0
		select {
		case <-dlq:
			got = 1
		case <-time.After(14 * time.Second):
		}
		out, _ := json.Marshal(map[string]any{"attemptsAtMs": times, "dlqMessages": got})
		fmt.Println(string(out))
	case "delay":
		t0 := nowMs()
		// [delay:start]
		dpub, _ := delay.NewPublisher(pub, delay.PublisherConfig{})
		m := message.NewMessage(watermill.NewUUID(), []byte(`{"id":"d1"}`))
		delay.Message(m, delay.For(30*time.Second))
		// [delay:end]
		msgs, _ := newSub().Subscribe(ctx, topic)
		var runs []float64
		var c2 int
		// [dedup:start] the shipped Deduplicator keeps keys in a per-process map (default window 1 min)
		router, _ := message.NewRouter(message.RouterConfig{}, logger)
		dd := middleware.Deduplicator{KeyFactory: middleware.NewMessageHasherFromMetadataField("id")}
		router.AddMiddleware(dd.Middleware)
		router.AddConsumerHandler("h2", ns+".dedup", newSub(), func(m *message.Message) error { c2++; return nil })
		// [dedup:end]
		go router.Run(ctx)
		<-router.Running()
		time.Sleep(300 * time.Millisecond)
		dpub.Publish(topic, m)
		for i := 0; i < 2; i++ {
			x := message.NewMessage(watermill.NewUUID(), []byte("x"))
			x.Metadata.Set("id", "d1")
			pub.Publish(ns+".dedup", x)
		}
		deadline := time.After(34 * time.Second)
	loop:
		for {
			select {
			case m := <-msgs:
				runs = append(runs, nowMs()-t0)
				m.Ack()
			case <-deadline:
				break loop
			}
		}
		out, _ := json.Marshal(map[string]any{"delayedMessageDeliveredAtMs": runs, "dedupHandlerRuns": c2})
		fmt.Println(string(out))
	}
	os.Exit(0)
}
