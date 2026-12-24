package main

import (
	"fmt"
	"os"
)

func main() {
	if len(os.Args) < 3 {
		fmt.Println("usage: qs asynq|wm|natsgo|sched worker|producer|retry|delay")
		os.Exit(2)
	}
	switch os.Args[1] {
	case "asynq":
		asynqMain(os.Args[2])
	case "wm":
		wmMain(os.Args[2])
	case "natsgo":
		natsMain(os.Args[2])
	case "sched":
		schedMain(os.Args[2:])
	}
}
