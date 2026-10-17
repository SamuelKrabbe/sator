package auth

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// Railway's edge documents X-Real-IP as the client address; X-Forwarded-For's
// leftmost entry is whatever the client sent. Untrusted, both are attacker-written.
func ClientIP(r *http.Request, trustProxy bool) string {
	if trustProxy {
		if ip := strings.TrimSpace(r.Header.Get("X-Real-IP")); ip != "" {
			return ip
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// An IPv6 subscriber is handed a whole /64, so a per-address key gave one device
// 2^64 fresh budgets.
func RateLimitKey(ip string) string {
	addr, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	addr = addr.Unmap()
	if addr.Is4() {
		return addr.String()
	}
	prefix, err := addr.WithZone("").Prefix(64)
	if err != nil {
		return ip
	}
	return prefix.String()
}
