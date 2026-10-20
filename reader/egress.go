package main

import (
	"net/netip"
	"net/url"
	"strings"
)

// The browser runs page code from a site we do not control; on Railway's private
// network a redirect or script must not reach the API, the database or metadata.
var blockedResolverRules = strings.Join([]string{
	"MAP *.internal ~NOTFOUND",
	"MAP *.local ~NOTFOUND",
	"MAP localhost ~NOTFOUND",
}, ", ")

// blockedRequest judges every request the page makes, redirects included. Names
// resolving to private addresses are left to blockedResolverRules, which also
// covers workers this interception cannot see.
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
	host := strings.ToLower(u.Hostname())
	if addr, err := netip.ParseAddr(host); err == nil {
		return !addr.IsGlobalUnicast() || addr.IsPrivate()
	}
	// A dotless name is a private-network short name, never a public site.
	return !strings.Contains(host, ".") || strings.HasSuffix(host, ".internal") || strings.HasSuffix(host, ".local")
}
