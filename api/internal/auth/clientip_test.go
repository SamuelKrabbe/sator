package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestClientIP(t *testing.T) {
	tests := []struct {
		name       string
		trustProxy bool
		realIP     string
		forwarded  string
		want       string
	}{
		{"untrusted ignores both headers", false, "1.1.1.1", "2.2.2.2", "192.0.2.1"},
		{"trusted reads X-Real-IP", true, "1.1.1.1", "2.2.2.2, 1.1.1.1", "1.1.1.1"},
		// O próprio cliente escreve a entrada mais à esquerda de X-Forwarded-For.
		{"trusted never reads X-Forwarded-For", true, "", "2.2.2.2", "192.0.2.1"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(http.MethodPost, "/", nil)
			r.RemoteAddr = "192.0.2.1:4321"
			if tt.realIP != "" {
				r.Header.Set("X-Real-IP", tt.realIP)
			}
			r.Header.Set("X-Forwarded-For", tt.forwarded)
			if got := ClientIP(r, tt.trustProxy); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestRateLimitKey(t *testing.T) {
	tests := []struct{ ip, want string }{
		{"203.0.113.7", "203.0.113.7"},
		{"::ffff:203.0.113.7", "203.0.113.7"},
		{"2001:db8:1:2::1", "2001:db8:1:2::/64"},
		{"2001:db8:1:2:ffff:ffff:ffff:ffff", "2001:db8:1:2::/64"},
		{"not-an-ip", "not-an-ip"},
	}
	for _, tt := range tests {
		if got := RateLimitKey(tt.ip); got != tt.want {
			t.Errorf("RateLimitKey(%q) = %q, want %q", tt.ip, got, tt.want)
		}
	}
}
