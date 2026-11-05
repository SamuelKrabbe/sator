package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"net/url"
	"sync"
	"testing"
	"time"
)

// fakeNet faz o papel do DNS e do mundo externo: nomes resolvem de uma tabela, e a
// conexão a um endereço público aprovado cai num listener de teste no loopback.
type fakeNet struct {
	t       *testing.T
	hosts   map[string][]string
	routes  map[string]string
	mu      sync.Mutex
	lookups []string
	dials   []string
}

func (f *fakeNet) lookup(_ context.Context, host string) ([]netip.Addr, error) {
	f.mu.Lock()
	f.lookups = append(f.lookups, host)
	f.mu.Unlock()
	raw, ok := f.hosts[host]
	if !ok {
		return nil, fmt.Errorf("no such host %s", host)
	}
	var out []netip.Addr
	for _, r := range raw {
		out = append(out, netip.MustParseAddr(r))
	}
	return out, nil
}

func (f *fakeNet) dial(ctx context.Context, network, address string) (net.Conn, error) {
	f.mu.Lock()
	f.dials = append(f.dials, address)
	f.mu.Unlock()
	to, ok := f.routes[address]
	if !ok {
		f.t.Errorf("dialed unrouted address %s", address)
		return nil, errors.New("unrouted")
	}
	var d net.Dialer
	return d.DialContext(ctx, network, to)
}

func (f *fakeNet) dialed() []string {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]string(nil), f.dials...)
}

func startTestProxy(t *testing.T, f *fakeNet) string {
	t.Helper()
	ctx, cancel := context.WithCancel(context.Background())
	p := &egressProxy{lookup: f.lookup, dial: f.dial}
	addr, err := p.start(ctx)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cancel()
		p.close()
	})
	return addr
}

// echoServer aceita no loopback, ecoa e conta conexões.
func echoServer(t *testing.T) (string, func() int) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { ln.Close() })
	var mu sync.Mutex
	n := 0
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			mu.Lock()
			n++
			mu.Unlock()
			go func() {
				defer c.Close()
				io.Copy(c, c)
			}()
		}
	}()
	return ln.Addr().String(), func() int { mu.Lock(); defer mu.Unlock(); return n }
}

func connect(t *testing.T, proxy, target string) (net.Conn, *bufio.Reader, int) {
	t.Helper()
	c, err := net.Dial("tcp", proxy)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close() })
	c.SetDeadline(time.Now().Add(5 * time.Second))
	fmt.Fprintf(c, "CONNECT %s HTTP/1.1\r\nHost: %s\r\n\r\n", target, target)
	br := bufio.NewReader(c)
	resp, err := http.ReadResponse(br, &http.Request{Method: http.MethodConnect})
	if err != nil {
		t.Fatalf("CONNECT %s: %v", target, err)
	}
	return c, br, resp.StatusCode
}

func TestProxy_ConnectRefusesAPrivateResolution(t *testing.T) {
	echo, accepted := echoServer(t)
	f := &fakeNet{t: t, hosts: map[string][]string{"evil.example.com": {"10.0.0.5"}}, routes: map[string]string{"10.0.0.5:443": echo}}
	proxy := startTestProxy(t, f)
	if _, _, status := connect(t, proxy, "evil.example.com:443"); status != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", status)
	}
	if d := f.dialed(); len(d) != 0 || accepted() != 0 {
		t.Fatalf("dialed %v, upstream accepted %d", d, accepted())
	}
}

func TestProxy_ConnectRefusesAMixedResolution(t *testing.T) {
	echo, accepted := echoServer(t)
	f := &fakeNet{t: t, hosts: map[string][]string{"mixed.example.com": {"93.184.215.14", "fd12:3456::1"}}, routes: map[string]string{"93.184.215.14:443": echo}}
	proxy := startTestProxy(t, f)
	if _, _, status := connect(t, proxy, "mixed.example.com:443"); status != http.StatusForbidden {
		t.Fatalf("status = %d, want 403", status)
	}
	if accepted() != 0 {
		t.Fatal("upstream reached")
	}
}

func TestProxy_ConnectTunnelsToTheVettedAddress(t *testing.T) {
	echo, accepted := echoServer(t)
	f := &fakeNet{t: t, hosts: map[string][]string{"www.pastocerto.com": {"93.184.215.14"}}, routes: map[string]string{"93.184.215.14:443": echo}}
	proxy := startTestProxy(t, f)
	c, br, status := connect(t, proxy, "www.pastocerto.com:443")
	if status != http.StatusOK {
		t.Fatalf("status = %d, want 200", status)
	}
	fmt.Fprint(c, "ping\n")
	line, err := br.ReadString('\n')
	if err != nil || line != "ping\n" {
		t.Fatalf("echo = %q, %v", line, err)
	}
	if d := f.dialed(); len(d) != 1 || d[0] != "93.184.215.14:443" || accepted() != 1 {
		t.Fatalf("dialed %v, accepted %d; want the vetted IP once", d, accepted())
	}
}

func TestProxy_ConnectRefusesLiteralAndNamedPrivateTargets(t *testing.T) {
	// Listener de loopback real: um IP privado literal nunca pode chegar ao dialer.
	echo, accepted := echoServer(t)
	_, port, _ := net.SplitHostPort(echo)
	f := &fakeNet{t: t, hosts: map[string][]string{}}
	proxy := startTestProxy(t, f)
	for _, target := range []string{
		echo,
		"[::1]:" + port,
		"localhost:" + port,
		"0.0.0.0:" + port,
		"169.254.169.254:80",
		"100.64.0.1:80",
		"[fd12:3456::1]:80",
		"[::ffff:10.0.0.5]:80",
		"sator-api.railway.internal:8080",
		"sator-api.railway.internal.:8080",
		"printer.local:80",
		"postgres:5432",
	} {
		if _, _, status := connect(t, proxy, target); status != http.StatusForbidden {
			t.Errorf("CONNECT %s: status = %d, want 403", target, status)
		}
	}
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.lookups) != 0 || len(f.dials) != 0 || accepted() != 0 {
		t.Fatalf("lookups %v, dials %v, accepted %d; want none", f.lookups, f.dials, accepted())
	}
}

func proxiedClient(proxy string) *http.Client {
	u := &url.URL{Scheme: "http", Host: proxy}
	return &http.Client{Transport: &http.Transport{Proxy: http.ProxyURL(u)}, Timeout: 5 * time.Second}
}

func TestProxy_ForwardsPlainHTTPToTheVettedAddress(t *testing.T) {
	var gotHost string
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotHost = r.Host
		fmt.Fprint(w, "hello")
	}))
	defer up.Close()
	f := &fakeNet{t: t, hosts: map[string][]string{"fonts.example.com": {"93.184.215.14"}}, routes: map[string]string{"93.184.215.14:80": up.Listener.Addr().String()}}
	proxy := startTestProxy(t, f)
	resp, err := proxiedClient(proxy).Get("http://fonts.example.com/a.css")
	if err != nil {
		t.Fatal(err)
	}
	body, _ := io.ReadAll(resp.Body)
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || string(body) != "hello" || gotHost != "fonts.example.com" {
		t.Fatalf("got %d %q host %q", resp.StatusCode, body, gotHost)
	}
}

func TestProxy_RefusesPlainHTTPToAPrivateResolution(t *testing.T) {
	reached := false
	up := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached = true }))
	defer up.Close()
	f := &fakeNet{t: t, hosts: map[string][]string{"evil.example.com": {"192.168.1.10"}}, routes: map[string]string{"192.168.1.10:80": up.Listener.Addr().String()}}
	proxy := startTestProxy(t, f)
	resp, err := proxiedClient(proxy).Get("http://evil.example.com/")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusForbidden || reached {
		t.Fatalf("status = %d, reached = %v; want 403 and unreached", resp.StatusCode, reached)
	}
}

func TestProxy_RefusesAnOriginFormRequest(t *testing.T) {
	proxy := startTestProxy(t, &fakeNet{t: t})
	resp, err := http.Get("http://" + proxy + "/")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
}

// upgrade manda o handshake de WebSocket com URI absoluta, a forma que um cliente usa
// para ws:// através de um proxy HTTP simples.
func upgrade(t *testing.T, proxy, target string) (*bufio.Reader, net.Conn, int) {
	t.Helper()
	c, err := net.Dial("tcp", proxy)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Close() })
	c.SetDeadline(time.Now().Add(5 * time.Second))
	u, _ := url.Parse(target)
	fmt.Fprintf(c, "GET %s HTTP/1.1\r\nHost: %s\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n", target, u.Host)
	br := bufio.NewReader(c)
	resp, err := http.ReadResponse(br, nil)
	if err != nil {
		t.Fatal(err)
	}
	return br, c, resp.StatusCode
}

func wsUpstream(t *testing.T) (string, func() bool) {
	t.Helper()
	var mu sync.Mutex
	reached := false
	up := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		reached = true
		mu.Unlock()
		c, brw, err := http.NewResponseController(w).Hijack()
		if err != nil {
			t.Error(err)
			return
		}
		defer c.Close()
		brw.WriteString("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n")
		brw.Flush()
		line, _ := brw.ReadString('\n')
		c.Write([]byte(line))
	}))
	t.Cleanup(up.Close)
	return up.Listener.Addr().String(), func() bool { mu.Lock(); defer mu.Unlock(); return reached }
}

func TestProxy_WebSocketUpgradeOverPlainHTTP(t *testing.T) {
	addr, reached := wsUpstream(t)
	f := &fakeNet{t: t, hosts: map[string][]string{
		"ws.example.com":   {"93.184.215.14"},
		"evil.example.com": {"10.1.2.3"},
	}, routes: map[string]string{"93.184.215.14:80": addr, "10.1.2.3:80": addr}}
	proxy := startTestProxy(t, f)

	if _, _, status := upgrade(t, proxy, "http://evil.example.com/socket"); status != http.StatusForbidden {
		t.Fatalf("private upgrade status = %d, want 403", status)
	}
	if reached() {
		t.Fatal("private upgrade reached the upstream")
	}

	br, c, status := upgrade(t, proxy, "http://ws.example.com/socket")
	if status != http.StatusSwitchingProtocols {
		t.Fatalf("public upgrade status = %d, want 101", status)
	}
	fmt.Fprint(c, "frame\n")
	if line, err := br.ReadString('\n'); err != nil || line != "frame\n" {
		t.Fatalf("echo = %q, %v", line, err)
	}
}

func TestProxy_ClosingEndsOpenTunnels(t *testing.T) {
	echo, _ := echoServer(t)
	f := &fakeNet{t: t, hosts: map[string][]string{"www.pastocerto.com": {"93.184.215.14"}}, routes: map[string]string{"93.184.215.14:443": echo}}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	p := &egressProxy{lookup: f.lookup, dial: f.dial}
	addr, err := p.start(ctx)
	if err != nil {
		t.Fatal(err)
	}
	c, br, status := connect(t, addr, "www.pastocerto.com:443")
	if status != http.StatusOK {
		t.Fatalf("status = %d", status)
	}
	p.close()
	if _, err := br.ReadString('\n'); err == nil {
		t.Fatal("tunnel still open after close")
	}
	c.Close()
}

func TestPublicAddr(t *testing.T) {
	for addr, want := range map[string]bool{
		"93.184.215.14":        true,
		"8.8.8.8":              true,
		"2606:4700::6810:84e5": true,
		"10.0.0.5":             false,
		"172.16.0.1":           false,
		"192.168.1.1":          false,
		"127.0.0.1":            false,
		"169.254.169.254":      false,
		"100.64.0.1":           false,
		"100.127.255.254":      false,
		"0.0.0.0":              false,
		"0.1.2.3":              false,
		"255.255.255.255":      false,
		"240.0.0.1":            false,
		"224.0.0.1":            false,
		"::":                   false,
		"::1":                  false,
		"fe80::1":              false,
		"fd00::1":              false,
		"fd12:3456::1":         false,
		"::ffff:10.0.0.5":      false,
		"::ffff:93.184.215.14": true,
		"64:ff9b::a00:5":       false,
		"::a00:5":              false,
		"ff02::1":              false,
	} {
		if got := publicAddr(netip.MustParseAddr(addr)); got != want {
			t.Errorf("publicAddr(%s) = %v, want %v", addr, got, want)
		}
	}
}

func TestEgressFlagsRouteEverythingThroughTheProxy(t *testing.T) {
	flags := egressFlags("127.0.0.1:4321")
	for name, want := range map[string]string{
		"proxy-server":                    "http://127.0.0.1:4321",
		"proxy-bypass-list":               "<-loopback>",
		"force-webrtc-ip-handling-policy": "disable_non_proxied_udp",
	} {
		if flags[name] != want {
			t.Errorf("%s = %v, want %q", name, flags[name], want)
		}
	}
}
