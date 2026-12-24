// launcher: start the server command, poll GET /health until 200, kill the server, exit.
// Used under hyperfine to time "process start to first 200" without a slow external poller.
package main

import (
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"time"
)

func main() {
	port, dir, args := os.Args[1], os.Args[2], os.Args[3:]
	cmd := exec.Command(args[0], args[1:]...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "PORT="+port)
	if err := cmd.Start(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(2)
	}
	client := &http.Client{Timeout: 200 * time.Millisecond}
	deadline := time.Now().Add(30 * time.Second)
	url := "http://127.0.0.1:" + port + "/health"
	for time.Now().Before(deadline) {
		if resp, err := client.Get(url); err == nil {
			resp.Body.Close()
			if resp.StatusCode == 200 {
				cmd.Process.Kill()
				cmd.Wait()
				return
			}
		}
		time.Sleep(500 * time.Microsecond)
	}
	cmd.Process.Kill()
	fmt.Fprintln(os.Stderr, "timeout")
	os.Exit(1)
}
