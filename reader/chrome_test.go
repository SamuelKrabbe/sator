package main

import (
	"errors"
	"fmt"
	"testing"

	"github.com/chromedp/chromedp"
)

func TestNavigateError(t *testing.T) {
	cases := []struct {
		err         error
		unreachable bool
	}{
		{&chromedp.LoadError{ErrorText: "net::ERR_TUNNEL_CONNECTION_FAILED"}, true},
		{fmt.Errorf("wrapped: %w", &chromedp.LoadError{ErrorText: "net::ERR_NAME_NOT_RESOLVED"}), true},
		// Quem recusou foi a nossa guarda; o site não respondeu nada.
		{&chromedp.LoadError{ErrorText: "net::ERR_BLOCKED_BY_CLIENT"}, false},
		{errors.New("websocket closed"), false},
	}
	for _, c := range cases {
		if got := errors.Is(navigateError(c.err), ErrSiteUnreachable); got != c.unreachable {
			t.Errorf("%v: unreachable = %v, want %v", c.err, got, c.unreachable)
		}
	}
}
