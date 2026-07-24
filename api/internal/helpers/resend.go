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

// ResendSender sends mail via the Resend HTTPS API (https://resend.com)
// instead of dialing SMTP directly. Some hosts (e.g. Railway's free/hobby
// tiers) block outbound SMTP entirely; Resend's API works over plain HTTPS,
// which isn't blocked.
type ResendSender struct {
	apiKey     string
	httpClient *http.Client
	// baseURL defaults to resendAPIURL; overridable in tests only.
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
