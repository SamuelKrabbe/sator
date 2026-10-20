package main

import "testing"

func TestBlockedRequest(t *testing.T) {
	cases := []struct {
		url     string
		blocked bool
	}{
		{"https://www.pastocerto.com/details/12/brs-piata", false},
		{"https://fonts.gstatic.com/s/roboto.woff2", false},
		{"data:image/png;base64,AAAA", false},
		{"http://sator-api.railway.internal:8080/health", true},
		{"http://sator-api.railway.internal.:8080/health", true},
		{"ws://100.64.0.1:8080/", true},
		{"http://calculadora-spv-api/health", true},
		{"http://localhost:8080/", true},
		{"http://169.254.169.254/latest/meta-data/", true},
		{"http://10.0.0.5/", true},
		{"http://192.168.1.1/", true},
		{"http://127.0.0.1:9222/json", true},
		{"http://[::1]/", true},
		{"http://[fd12:3456::1]/", true},
		{"http://0.0.0.0/", true},
		{"file:///etc/passwd", true},
		{"ftp://example.com/x", true},
		{"::not a url", true},
	}
	for _, c := range cases {
		if got := blockedRequest(c.url); got != c.blocked {
			t.Errorf("blockedRequest(%q) = %v, want %v", c.url, got, c.blocked)
		}
	}
}
