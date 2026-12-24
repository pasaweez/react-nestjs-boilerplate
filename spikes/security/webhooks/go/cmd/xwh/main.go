// CLI used by the cross-language driver. Same JSON contract as ts/xwh.mjs.
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"

	wh "sec/webhooks"
)

type in struct {
	Impl    string            `json:"impl"`
	Secrets []string          `json:"secrets"`
	ID      string            `json:"id"`
	Ts      int64             `json:"ts"`
	Body    string            `json:"body"`
	Headers map[string]string `json:"headers"`
}

func main() {
	var x in
	if err := json.NewDecoder(os.Stdin).Decode(&x); err != nil {
		fmt.Fprint(os.Stderr, err)
		os.Exit(2)
	}
	if os.Args[1] == "sign" {
		sig, err := wh.Sign(x.Impl, x.Secrets, x.ID, x.Ts, []byte(x.Body))
		if err != nil {
			fmt.Fprint(os.Stderr, err)
			os.Exit(2)
		}
		fmt.Print(sig)
		return
	}
	h := http.Header{}
	for k, v := range x.Headers {
		h.Set(k, v)
	}
	_ = time.Now
	if err := wh.Verify(x.Impl, x.Secrets, h, []byte(x.Body)); err != nil {
		fmt.Fprint(os.Stderr, err)
		os.Exit(1)
	}
}
