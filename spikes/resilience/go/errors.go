package main

import (
	"context"
	"errors"
	"fmt"
	"net"
)

// Domain errors. Sentinels for kinds, one typed error where data travels with it.
var (
	ErrTimeout     = errors.New("upstream timeout")
	ErrNetwork     = errors.New("upstream network error")
	ErrBadData     = errors.New("upstream bad data")
	ErrCircuitOpen = errors.New("upstream circuit open")
)

type StatusError struct{ Status int }

func (e *StatusError) Error() string { return fmt.Sprintf("upstream status %d", e.Status) }

// classify turns a transport error into a domain error, keeping the cause (%w twice, Go 1.20+).
func classify(err error) error {
	var ne net.Error
	if errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &ne) && ne.Timeout()) {
		return fmt.Errorf("%w: %w", ErrTimeout, err)
	}
	return fmt.Errorf("%w: %w", ErrNetwork, err)
}
