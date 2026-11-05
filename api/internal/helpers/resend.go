package helpers

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

const resendAPIURL = "https://api.resend.com/emails"

// ResendSender usa HTTPS, não SMTP: alguns hosts bloqueiam SMTP de saída.
type ResendSender struct {
	apiKey     string
	httpClient *http.Client
	// baseURL é resendAPIURL por padrão; só os testes o trocam.
	baseURL string
}

func NewResendSender(apiKey string, timeout time.Duration) *ResendSender {
	return &ResendSender{
		apiKey:     apiKey,
		httpClient: &http.Client{Timeout: timeout},
		baseURL:    resendAPIURL,
	}
}

func (r *ResendSender) SendHTML(ctx context.Context, from, to, subject, html string) error {
	payload, err := json.Marshal(struct {
		From    string   `json:"from"`
		To      []string `json:"to"`
		Subject string   `json:"subject"`
		HTML    string   `json:"html"`
	}{From: from, To: []string{to}, Subject: subject, HTML: html})
	if err != nil {
		return fmt.Errorf("marshal resend payload: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, r.baseURL, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("build resend request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+r.apiKey)

	resp, err := r.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("resend request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 300 {
		var errBody bytes.Buffer
		errBody.ReadFrom(resp.Body)
		return fmt.Errorf("resend send failed (%d): %s", resp.StatusCode, errBody.String())
	}

	return nil
}
