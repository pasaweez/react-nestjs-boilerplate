package main

import (
	"os"
	"os/exec"
	"strconv"
	"strings"
)

// readRSS returns this process's resident set size in MB, measured by `ps` (same measure as the TS side).
func readRSS() float64 {
	out, err := exec.Command("ps", "-o", "rss=", "-p", strconv.Itoa(os.Getpid())).Output()
	if err != nil {
		return -1
	}
	kb, _ := strconv.ParseFloat(strings.TrimSpace(string(out)), 64)
	return kb / 1024
}
