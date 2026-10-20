package main

import (
	"net/netip"
	"net/url"
	"strings"
)

// The browser runs page code from a site we do not control; on Railway's private
// network a redirect or script must not reach the API, the database or metadata.
// egressProxy is the boundary; these rules only cover what Chromium resolves itself.
var blockedResolverRules = strings.Join([]string{
	"MAP *.internal ~NOTFOUND",
	"MAP *.local ~NOTFOUND",
	"MAP localhost ~NOTFOUND",
}, ", ")

// egressFlags send all of the browser's traffic through the proxy at proxyAddr.
// Chromium bypasses a proxy for loopback unless told not to, and WebRTC sends
// UDP straight to any host unless limited to what the proxy can carry.
func egressFlags(proxyAddr string) map[string]any {
	return map[string]any{
		"proxy-server":                    "http://" + proxyAddr,
		"proxy-bypass-list":               "<-loopback>",
		"force-webrtc-ip-handling-policy": "disable_non_proxied_udp",
		"host-resolver-rules":             blockedResolverRules,
	}
}

// IPv4 ranges IsGlobalUnicast and IsPrivate let through: "this network",
// carrier-grade NAT, IETF protocol assignments, benchmarking and reserved.
var nonPublicV4 = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("240.0.0.0/4"),
}

// Only 2000::/3 is allocated global unicast; it excludes ULA (Railway's private
// network), NAT64 and IPv4-compatible forms that could reach a private IPv4.
var globalV6 = netip.MustParsePrefix("2000::/3")

// publicAddr reports whether a is an address on the public internet.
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

// blockedName refuses names only a private network resolves. A dotless name is
// a private-network short name, never a public site.
func blockedName(host string) bool {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	return !strings.Contains(host, ".") || strings.HasSuffix(host, ".internal") || strings.HasSuffix(host, ".local")
}

// blockedRequest fails a page's request early, before it reaches egressProxy,
// and refuses schemes the proxy never sees.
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
