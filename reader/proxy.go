package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httputil"
	"net/netip"
	"strconv"
	"strings"
	"time"
)

const (
	dialTimeout   = 10 * time.Second
	headerTimeout = 10 * time.Second
)

var errNotPublic = errors.New("not a public address")

// egressProxy is the browser's only way out: Chromium sends every http, https,
// ws and wss request here, WebSocket handshakes included, which CDP never pauses.
// It resolves names itself and dials only the address it vetted.
type egressProxy struct {
	lookup func(ctx context.Context, host string) ([]netip.Addr, error)
	dial   func(ctx context.Context, network, address string) (net.Conn, error)

	srv       *http.Server
	forward   *httputil.ReverseProxy
	transport *http.Transport
	cancel    context.CancelFunc
}

func newEgressProxy() *egressProxy {
	d := &net.Dialer{Timeout: dialTimeout}
	return &egressProxy{
		lookup: func(ctx context.Context, host string) ([]netip.Addr, error) {
			return net.DefaultResolver.LookupNetIP(ctx, "ip", host)
		},
		dial: d.DialContext,
	}
}

// start listens on a random loopback port; everything it opened ends with ctx
// or close.
func (p *egressProxy) start(ctx context.Context) (string, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return "", err
	}
	ctx, p.cancel = context.WithCancel(ctx)
	errorLog := slog.NewLogLogger(slog.Default().Handler(), slog.LevelWarn)
	p.transport = &http.Transport{
		Proxy: nil,
		DialContext: func(ctx context.Context, _, addr string) (net.Conn, error) {
			return p.dialVetted(ctx, addr)
		},
		ResponseHeaderTimeout: 30 * time.Second,
		IdleConnTimeout:       30 * time.Second,
	}
	p.forward = &httputil.ReverseProxy{
		Rewrite:      func(*httputil.ProxyRequest) {},
		Transport:    p.transport,
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) { refuse(w, r.URL.String(), err) },
		ErrorLog:     errorLog,
	}
	p.srv = &http.Server{
		Handler:           p,
		ReadHeaderTimeout: headerTimeout,
		BaseContext:       func(net.Listener) context.Context { return ctx },
		IdleTimeout:       30 * time.Second,
		ErrorLog:          errorLog,
	}
	go func() {
		if err := p.srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			slog.Error("egress proxy stopped", "err", err)
		}
	}()
	return ln.Addr().String(), nil
}

// close also cancels the base context, which ends the hijacked tunnels and
// upgrades http.Server.Close leaves open.
func (p *egressProxy) close() {
	p.cancel()
	if err := p.srv.Close(); err != nil {
		slog.Warn("close egress proxy", "err", err)
	}
	p.transport.CloseIdleConnections()
}

func (p *egressProxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method == http.MethodConnect {
		p.tunnel(w, r)
		return
	}
	if r.URL.Scheme != "http" || r.URL.Host == "" {
		http.Error(w, "absolute http URL or CONNECT only", http.StatusBadRequest)
		return
	}
	p.forward.ServeHTTP(w, r)
}

func (p *egressProxy) tunnel(w http.ResponseWriter, r *http.Request) {
	up, err := p.dialVetted(r.Context(), r.Host)
	if err != nil {
		refuse(w, r.Host, err)
		return
	}
	client, buf, err := http.NewResponseController(w).Hijack()
	if err != nil {
		up.Close()
		slog.Warn("egress proxy hijack", "url", r.Host, "err", err)
		return
	}
	if _, err := client.Write([]byte("HTTP/1.1 200 Connection established\r\n\r\n")); err != nil {
		client.Close()
		up.Close()
		return
	}
	done := make(chan struct{}, 2)
	go func() { io.Copy(up, buf.Reader); done <- struct{}{} }()
	go func() { io.Copy(client, up); done <- struct{}{} }()
	pending := 2
	select {
	case <-done:
		pending--
	case <-r.Context().Done():
	}
	client.Close()
	up.Close()
	for ; pending > 0; pending-- {
		<-done
	}
}

func refuse(w http.ResponseWriter, target string, err error) {
	if errors.Is(err, errNotPublic) {
		slog.Warn("blocked request", "url", target, "err", err)
		http.Error(w, "blocked", http.StatusForbidden)
		return
	}
	slog.Warn("egress proxy", "url", target, "err", err)
	http.Error(w, "upstream unreachable", http.StatusBadGateway)
}

// dialVetted resolves once and dials the vetted IP, never the name, so a DNS
// answer cannot change between the check and the connection.
func (p *egressProxy) dialVetted(ctx context.Context, hostport string) (net.Conn, error) {
	host, rawPort, err := net.SplitHostPort(hostport)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", errNotPublic, err)
	}
	port, err := strconv.ParseUint(rawPort, 10, 16)
	if err != nil || port == 0 {
		return nil, fmt.Errorf("%w: bad port %q", errNotPublic, rawPort)
	}
	ctx, cancel := context.WithTimeout(ctx, dialTimeout)
	defer cancel()
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	var addrs []netip.Addr
	if addr, err := netip.ParseAddr(host); err == nil {
		addrs = []netip.Addr{addr}
	} else if blockedName(host) {
		return nil, fmt.Errorf("%w: %s is a private-network name", errNotPublic, host)
	} else if addrs, err = p.lookup(ctx, host); err != nil {
		return nil, fmt.Errorf("resolve %s: %w", host, err)
	}
	if len(addrs) == 0 {
		return nil, fmt.Errorf("resolve %s: no addresses", host)
	}
	for _, a := range addrs {
		if !publicAddr(a) {
			return nil, fmt.Errorf("%w: %s is %s", errNotPublic, host, a)
		}
	}
	var errs []error
	for _, a := range addrs {
		c, err := p.dial(ctx, "tcp", netip.AddrPortFrom(a.Unmap(), uint16(port)).String())
		if err == nil {
			return c, nil
		}
		errs = append(errs, err)
	}
	return nil, errors.Join(errs...)
}
