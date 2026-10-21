// Package pastocerto fills cultivar details from one Pasto Certo page, read by
// the separate reader service: only a browser can render it, and the API
// container carries no Chromium.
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
	// The reader's own budget is 30s; a service woken from sleep needs a few more.
	readerTimeout    = 45 * time.Second
	maxResponseBytes = 1 << 20
)

// AllowedURL accepts only a Pasto Certo details page. The reader checks the
// same, but a bad paste should answer before a sleeping service is woken.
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

// NewClient with an empty URL or token answers every read ErrReaderUnavailable,
// so an environment without the reader still starts.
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
