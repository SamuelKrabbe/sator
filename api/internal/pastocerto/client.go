// Package pastocerto preenche detalhes de cultivar a partir de uma página do Pasto Certo, lida
// pelo serviço reader separado: só um navegador a renderiza, e o container da API não tem Chromium.
package pastocerto

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

const (
	// O orçamento do próprio reader é 30s; um serviço acordando do sleep precisa de alguns a mais.
	readerTimeout    = 45 * time.Second
	maxResponseBytes = 1 << 20
)

// AllowedURL aceita só uma página de detalhes do Pasto Certo. O reader confere o
// mesmo, mas uma colagem errada deve responder antes de acordar um serviço dormindo.
func AllowedURL(raw string) (string, bool) {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err != nil || u.Scheme != "https" || u.User != nil || u.Host != "www.pastocerto.com" {
		return "", false
	}
	if !strings.HasPrefix(u.Path, "/details/") || len(u.Path) == len("/details/") {
		return "", false
	}
	u.RawQuery, u.Fragment = "", ""
	return u.String(), true
}

type Client struct {
	baseURL    string
	token      string
	httpClient *http.Client
}

// NewClient com URL ou token vazio responde ErrReaderUnavailable a toda leitura,
// para um ambiente sem o reader ainda subir.
func NewClient(baseURL, token string) *Client {
	return &Client{
		baseURL:    strings.TrimRight(baseURL, "/"),
		token:      token,
		httpClient: &http.Client{Timeout: readerTimeout},
	}
}

func (c *Client) Read(ctx context.Context, pageURL string) ([]Pair, error) {
	if c.baseURL == "" || c.token == "" {
		return nil, fmt.Errorf("%w: READER_URL or READER_TOKEN is not set", myerrors.ErrReaderUnavailable)
	}
	payload, err := json.Marshal(map[string]string{"url": pageURL})
	if err != nil {
		return nil, fmt.Errorf("marshal reader request: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+"/read", bytes.NewReader(payload))
	if err != nil {
		return nil, fmt.Errorf("%w: %v", myerrors.ErrReaderUnavailable, err)
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		var netErr interface{ Timeout() bool }
		if errors.Is(err, context.DeadlineExceeded) || (errors.As(err, &netErr) && netErr.Timeout()) {
			return nil, fmt.Errorf("%w: %v", myerrors.ErrPastoCertoNotLoaded, err)
		}
		return nil, fmt.Errorf("%w: %v", myerrors.ErrReaderUnavailable, err)
	}
	defer resp.Body.Close()

	var body struct {
		Pairs []Pair `json:"pairs"`
		Code  string `json:"code"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, maxResponseBytes)).Decode(&body); err != nil {
		return nil, fmt.Errorf("%w: reader answered %d with an unreadable body: %v", myerrors.ErrReaderUnavailable, resp.StatusCode, err)
	}
	switch {
	case resp.StatusCode == http.StatusOK:
		return body.Pairs, nil
	case resp.StatusCode == http.StatusGatewayTimeout:
		return nil, myerrors.ErrPastoCertoNotLoaded
	case body.Code == "url_not_allowed":
		return nil, myerrors.ErrPastoCertoURLInvalid
	case body.Code == "site_unreachable":
		return nil, myerrors.ErrPastoCertoUnreachable
	}
	return nil, fmt.Errorf("%w: reader answered %d %s", myerrors.ErrReaderUnavailable, resp.StatusCode, body.Code)
}
