# reader

Opens one Pasto Certo cultivar page in headless Chromium and returns the
label/value pairs it shows. Admin's "Preencher pelo Pasto Certo" goes through the
API (`POST /api/v{major}/pasto-certo/read`), which calls this service, maps the
pairs onto cultivar details and answers the form. Nothing is saved until staff
press Salvar.

It is a separate service because only a browser can read the page: the HTML is an
empty shell, and the data arrives from an API whose requests the page signs in
its own code. The API container carries no Chromium.

## Contract

`POST /read` with `Authorization: Bearer $READER_TOKEN` and `{"url": "..."}`.

| Status | Body | Meaning |
|---|---|---|
| 200 | `{"pairs": [{"tab", "label", "value"}]}` | every variable on every tab |
| 400 | `{"code": "url_not_allowed"}` | not `https://www.pastocerto.com/details/...` |
| 401 | `{"code": "unauthorized"}` | token missing or wrong |
| 503 | `{"code": "busy"}` | another read held the browser past the deadline |
| 504 | `{"code": "page_not_loaded"}` | no tabs rendered within 30s |
| 502 | `{"code": "site_unreachable"}` | the navigation failed with a `net::ERR_*`: Pasto Certo is down |
| 502 | `{"code": "read_failed"}` | Chromium failed |

`GET /health` answers 204.

The service knows nothing about Sator's fields. Label mapping, value parsing and
the "page changed shape" check live in `api/internal/pastocerto`.

## How a read works

A fresh browser profile per read. On a cold profile the site first syncs its whole
catalogue into IndexedDB (~16MB, ~8s) and renders an empty page until a reload,
so the reader reloads every 8s until the tabs appear. Then it clicks each tab and
reads `[id^="varitem_"]` cards from that tab's window item. A read takes ~10s.

Reads run one at a time: each is a Chromium process.

## Run

```
READER_TOKEN=dev go run .            # needs headless-shell or Chrome on PATH
podman build -t sator-reader . && podman run -e READER_TOKEN=dev -p 8080:8080 sator-reader
```

`go test ./...`, `go vet ./...`, `gofmt -l .`. Tests never open a browser or reach
the network; the Chromium path was verified by hand against the live site. The
egress boundary has a real-browser check CI does not run:

```
READER_E2E_CHROME=/path/to/chrome-headless-shell go test -tags chromium_e2e -run TestChromiumEgress .
```

## Deploy

A Railway service rooted at `/reader`, watch path `/reader/**`, built from the
`Dockerfile` (`chromedp/headless-shell`, pinned). Variables: `READER_TOKEN` (also
set as the API's `READER_TOKEN`) and `PORT` (Railway's). Reach it over the
private network; set the API's `READER_URL` to that address. It may sleep when
idle: the API's client waits 45s to cover the wake-up.

The page is code we do not control, so it must not reach the API, Postgres or
anything else on the private network. Each read starts a forward proxy on a random
loopback port (`proxy.go`) and Chromium sends everything through it: http and
https, WebSockets, workers, redirects, loopback too (`--proxy-bypass-list=<-loopback>`),
and WebRTC is held to TCP through it (`disable_non_proxied_udp`), since a STUN
server is otherwise a raw UDP packet to any address. The proxy resolves each name
itself, refuses unless every address is public (`publicAddr` in `egress.go`: no
private, loopback, link-local, CGNAT `100.64/10`, ULA `fd00::/8` that Railway's
private network uses, or reserved ranges), then dials the vetted IP rather than
the name, so DNS rebinding cannot swap it. Dotless names, `*.internal` and
`*.local` are refused unresolved; any port is fine. CDP's Fetch domain also fails
blocked URLs before they leave the page, but it never pauses a WebSocket
handshake, so the proxy is the boundary. Refusals log a `blocked request` warning.
