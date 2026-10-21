// Command reader opens one Pasto Certo cultivar page in headless Chromium and
// returns the label/value pairs it shows. The API maps them; this service knows
// nothing about Sator's fields.
package main

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"
)

const (
	readTimeout  = 30 * time.Second
	maxBodyBytes = 4 << 10
	allowedHost  = "www.pastocerto.com"
	allowedPath  = "/details/"
)

// Pair is one variable as the page shows it, under the tab it sits in.
type Pair struct {
	Tab   string `json:"tab"`
	Label string `json:"label"`
	Value string `json:"value"`
}

// ErrPageNotLoaded means the page never rendered its tabs before the deadline.
var ErrPageNotLoaded = errors.New("page did not load")

// ErrSiteUnreachable means Pasto Certo itself did not answer the navigation.
var ErrSiteUnreachable = errors.New("site unreachable")

type pageReader interface {
	Read(ctx context.Context, pageURL string) ([]Pair, error)
}

type server struct {
	token  string
	reader pageReader
	// Chromium per read is the memory cost, so reads run one at a time.
	slot chan struct{}
}

func newServer(token string, reader pageReader) *server {
	return &server{token: token, reader: reader, slot: make(chan struct{}, 1)}
}

func (s *server) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("POST /read", s.handleRead)
	return mux
}

func (s *server) authorized(r *http.Request) bool {
	got, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	return ok && subtle.ConstantTimeCompare([]byte(got), []byte(s.token)) == 1
}

// allowedURL accepts only a Pasto Certo details page, so the service cannot be
// pointed at anything else, internal addresses included.
func allowedURL(raw string) (string, bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host != allowedHost {
		return "", false
	}
	if !strings.HasPrefix(u.Path, allowedPath) || len(u.Path) == len(allowedPath) {
		return "", false
	}
	u.RawQuery, u.Fragment = "", ""
	return u.String(), true
}

func (s *server) handleRead(w http.ResponseWriter, r *http.Request) {
	if !s.authorized(r) {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	var body struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxBodyBytes)).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_body")
		return
	}
	pageURL, ok := allowedURL(body.URL)
	if !ok {
		writeError(w, http.StatusBadRequest, "url_not_allowed")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), readTimeout)
	defer cancel()
	select {
	case s.slot <- struct{}{}:
		defer func() { <-s.slot }()
	case <-ctx.Done():
		writeError(w, http.StatusServiceUnavailable, "busy")
		return
	}

	started := time.Now()
	pairs, err := s.reader.Read(ctx, pageURL)
	if err != nil {
		slog.Error("read failed", "url", pageURL, "elapsed", time.Since(started), "err", err)
		if errors.Is(err, ErrPageNotLoaded) || errors.Is(err, context.DeadlineExceeded) {
			writeError(w, http.StatusGatewayTimeout, "page_not_loaded")
			return
		}
		if errors.Is(err, ErrSiteUnreachable) {
			writeError(w, http.StatusBadGateway, "site_unreachable")
			return
		}
		writeError(w, http.StatusBadGateway, "read_failed")
		return
	}
	slog.Info("read", "url", pageURL, "pairs", len(pairs), "elapsed", time.Since(started))
	writeJSON(w, http.StatusOK, map[string]any{"pairs": pairs})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		slog.Error("write response", "err", err)
	}
}

func writeError(w http.ResponseWriter, status int, code string) {
	writeJSON(w, status, map[string]string{"code": code})
}

func main() {
	token := os.Getenv("READER_TOKEN")
	if token == "" {
		slog.Error("READER_TOKEN is required")
		os.Exit(1)
	}
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	srv := &http.Server{
		Addr:              ":" + port,
		Handler:           newServer(token, chromeReader{}).routes(),
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      readTimeout + 10*time.Second,
	}
	slog.Info("reader listening", "port", port)
	if err := srv.ListenAndServe(); err != nil {
		slog.Error("server stopped", "err", err)
		os.Exit(1)
	}
}
