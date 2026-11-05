package main

import (
	"net/netip"
	"net/url"
	"strings"
)

// Código de um site alheio não pode alcançar API, banco nem metadados na rede privada
// do Railway. A fronteira é egressProxy; isto cobre só o que o Chromium resolve sozinho.
var blockedResolverRules = strings.Join([]string{
	"MAP *.internal ~NOTFOUND",
	"MAP *.local ~NOTFOUND",
	"MAP localhost ~NOTFOUND",
}, ", ")

// egressFlags põe todo o tráfego pelo proxy: sem isso o Chromium pula o proxy no
// loopback e o WebRTC manda UDP direto para qualquer host.
func egressFlags(proxyAddr string) map[string]any {
	return map[string]any{
		"proxy-server":                    "http://" + proxyAddr,
		"proxy-bypass-list":               "<-loopback>",
		"force-webrtc-ip-handling-policy": "disable_non_proxied_udp",
		"host-resolver-rules":             blockedResolverRules,
	}
}

// Faixas IPv4 que IsGlobalUnicast e IsPrivate deixam passar: "this network", CGNAT,
// atribuições de protocolo da IETF, benchmarking e reservadas.
var nonPublicV4 = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("240.0.0.0/4"),
}

// Só 2000::/3 é unicast global alocado; exclui ULA (rede privada do Railway), NAT64
// e formas IPv4-compatíveis que alcançariam um IPv4 privado.
var globalV6 = netip.MustParsePrefix("2000::/3")

// publicAddr informa se a é um endereço da internet pública.
func publicAddr(a netip.Addr) bool {
	a = a.Unmap()
	if !a.IsGlobalUnicast() || a.IsPrivate() || a.Zone() != "" {
		return false
	}
	if a.Is6() {
		return globalV6.Contains(a)
	}
	for _, p := range nonPublicV4 {
		if p.Contains(a) {
			return false
		}
	}
	return true
}

// blockedName recusa nomes que só uma rede privada resolve. Nome sem ponto é nome
// curto de rede privada, nunca um site público.
func blockedName(host string) bool {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	return !strings.Contains(host, ".") || strings.HasSuffix(host, ".internal") || strings.HasSuffix(host, ".local")
}

// blockedRequest derruba a requisição da página antes de chegar ao egressProxy e
// recusa esquemas que o proxy nunca vê.
func blockedRequest(raw string) bool {
	u, err := url.Parse(raw)
	if err != nil {
		return true
	}
	switch u.Scheme {
	case "data", "blob":
		return false
	case "http", "https", "ws", "wss":
	default:
		return true
	}
	host := u.Hostname()
	if addr, err := netip.ParseAddr(host); err == nil {
		return !publicAddr(addr)
	}
	return blockedName(host)
}
