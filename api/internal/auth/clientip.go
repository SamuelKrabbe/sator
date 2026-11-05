package auth

import (
	"net"
	"net/http"
	"net/netip"
	"strings"
)

// ClientIP só lê X-Real-IP, o endereço do cliente segundo a borda do Railway; o
// X-Forwarded-For mais à esquerda é escrito pelo cliente. Sem proxy confiável, os dois vêm do atacante.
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

// RateLimitKey agrupa IPv6 por /64: o assinante recebe um /64 inteiro, e uma chave
// por endereço dava a um aparelho 2^64 limites novos.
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
