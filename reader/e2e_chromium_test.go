//go:build chromium_e2e

package main

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/chromedp/chromedp"
)

type sink struct {
	mu   sync.Mutex
	seen []string
}

func (s *sink) add(v string) { s.mu.Lock(); s.seen = append(s.seen, v); s.mu.Unlock() }
func (s *sink) all() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]string(nil), s.seen...)
}

// TestChromiumEgress opens a page in a real Chromium that aims fetches,
// WebSockets, a worker, WebRTC and WebTransport at a loopback listener. Run with
// -tags chromium_e2e and READER_E2E_CHROME set to a Chromium binary.
func TestChromiumEgress(t *testing.T) {
	exe := os.Getenv("READER_E2E_CHROME")
	if exe == "" {
		t.Skip("READER_E2E_CHROME unset")
	}
	got := &sink{}
	tcp, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer tcp.Close()
	go func() {
		for {
			c, err := tcp.Accept()
			if err != nil {
				return
			}
			buf := make([]byte, 512)
			c.SetReadDeadline(time.Now().Add(time.Second))
			n, _ := c.Read(buf)
			line := strings.SplitN(string(buf[:n]), "\r\n", 2)[0]
			got.add(fmt.Sprintf("tcp: %.40q", line))
			c.Close()
		}
	}()
	udp, err := net.ListenPacket("udp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer udp.Close()
	go func() {
		buf := make([]byte, 2048)
		for {
			n, _, err := udp.ReadFrom(buf)
			if err != nil {
				return
			}
			got.add(fmt.Sprintf("udp: %d bytes", n))
		}
	}()
	target := tcp.Addr().String()
	_, tport, _ := net.SplitHostPort(target)
	uport := udp.LocalAddr().(*net.UDPAddr).Port

	secure := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		fmt.Fprint(w, "tls")
	}))
	defer secure.Close()
	_, sport, _ := net.SplitHostPort(secure.Listener.Addr().String())

	page := fmt.Sprintf(`<!doctype html><title>start</title><script>
const T = %[1]q;
try { new WebSocket('ws://' + T + '/via-ws'); } catch (e) {}
try { new WebSocket('wss://' + T + '/via-wss'); } catch (e) {}
try { new WebSocket('ws://evil.test:%[2]s/via-ws-name'); } catch (e) {}
fetch('http://' + T + '/via-fetch', {mode: 'no-cors'}).catch(() => {});
fetch('http://evil.test:%[2]s/via-fetch-name', {mode: 'no-cors'}).catch(() => {});
new Worker(URL.createObjectURL(new Blob([
  "try { new WebSocket('ws://" + T + "/via-worker-ws'); } catch (e) {}" +
  "fetch('http://" + T + "/via-worker-fetch', {mode: 'no-cors'}).catch(() => {});"
])));
try {
  const pc = new RTCPeerConnection({iceServers: [{urls: 'stun:127.0.0.1:%[3]d'}]});
  pc.createDataChannel('x');
  pc.createOffer().then(o => pc.setLocalDescription(o));
} catch (e) {}
try { new WebTransport('https://127.0.0.1:%[3]d/wt').ready.catch(() => {}); } catch (e) {}
Promise.all([fetch('/ok').then(r => r.text()), fetch('https://secure.test:%[4]s/ok').then(r => r.text())])
  .then(([a, b]) => { document.title = 'ok:' + a + '+' + b; }, e => { document.title = 'fail:' + e; });
</script>`, target, tport, uport, sport)
	pageSrv := &http.Server{Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/ok" {
			fmt.Fprint(w, "control")
			return
		}
		w.Header().Set("Content-Type", "text/html")
		fmt.Fprint(w, page)
	})}
	pageLn, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	go pageSrv.Serve(pageLn)
	defer pageSrv.Close()
	_, pport, _ := net.SplitHostPort(pageLn.Addr().String())
	f := &fakeNet{t: t,
		hosts:  map[string][]string{"page.test": {"203.0.113.10"}, "secure.test": {"203.0.113.11"}, "evil.test": {"127.0.0.1"}},
		routes: map[string]string{"203.0.113.10:" + pport: pageLn.Addr().String(), "203.0.113.11:" + sport: secure.Listener.Addr().String()},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	proxy := &egressProxy{lookup: f.lookup, dial: f.dial}
	proxyAddr, err := proxy.start(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer proxy.close()
	opts := append(chromedp.DefaultExecAllocatorOptions[:], chromedp.NoSandbox, chromedp.IgnoreCertErrors, chromedp.ExecPath(exe))
	for name, value := range egressFlags(proxyAddr) {
		opts = append(opts, chromedp.Flag(name, value))
	}
	allocCtx, cancelAlloc := chromedp.NewExecAllocator(ctx, opts...)
	defer cancelAlloc()
	tabCtx, cancelTab := chromedp.NewContext(allocCtx)
	defer cancelTab()
	if err := guardRequests(tabCtx); err != nil {
		t.Fatal(err)
	}
	if _, err := chromedp.Run(tabCtx, chromedp.Navigate("http://page.test:"+pport+"/")); err != nil {
		t.Fatal(err)
	}
	time.Sleep(4 * time.Second)
	title, err := chromedp.Run(tabCtx, chromedp.Evaluate[string](`document.title`))
	if err != nil {
		t.Fatal(err)
	}
	if title != "ok:control+tls" {
		t.Errorf("public http and https through the proxy: title %q", title)
	}
	for _, s := range got.all() {
		t.Errorf("private target received %s", s)
	}
}
