// Command reader abre uma página de cultivar do Pasto Certo no Chromium headless e
// devolve os pares rótulo/valor; quem os mapeia para os campos do Sator é a API.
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

// Pair é uma variável como a página a mostra, sob a aba em que está.
type Pair struct {
	Tab   string `json:"tab"`
	Label string `json:"label"`
	Value string `json:"value"`
}

// ErrPageNotLoaded indica que a página não renderizou as abas antes do prazo.
var ErrPageNotLoaded = errors.New("page did not load")

// ErrSiteUnreachable indica que o próprio Pasto Certo não respondeu à navegação.
var ErrSiteUnreachable = errors.New("site unreachable")

type pageReader interface {
	Read(ctx context.Context, pageURL string) ([]Pair, error)
}

type server struct {
	token  string
	reader pageReader
	// Cada leitura é um Chromium inteiro na memória, então rodam uma por vez.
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

// allowedURL aceita só uma página de detalhes do Pasto Certo, para o serviço não
// poder ser apontado para mais nada, endereços internos inclusive.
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
