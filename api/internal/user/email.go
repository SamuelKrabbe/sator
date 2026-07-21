package user

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
)

const resendAPIURL = "https://api.resend.com/emails"

var emailHTTPClient = &http.Client{
	Timeout: 10 * time.Second,
}

type EmailService struct {
	apiKey   string
	fromAddr string
	appURL   string
	appName  string
}

func NewEmailService(cfg *config.Config) *EmailService {
	appURL := cfg.AppURL

	if cfg.IsDev {
		appURL = cfg.DevURL
	}

	// Dynamic fallback for the App Name
	appName := cfg.AppName
	if appName == "" {
		appName = "Sator"
	}

	return &EmailService{
		apiKey:   cfg.ResendAPIKey,
		fromAddr: cfg.EmailFrom,
		appURL:   appURL,
		appName:  appName,
	}
}

type resendRequest struct {
	From    string   `json:"from"`
	To      []string `json:"to"`
	Subject string   `json:"subject"`
	HTML    string   `json:"html"`
}

func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiry int64) error {
	// Without a Resend API key/from-address there's nothing to authenticate
	// or send with — every invite would otherwise POST to Resend with an
	// empty Authorization header and fail there instead, e.g. in any local
	// or test environment that doesn't set these.
	if e.apiKey == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping invite email to %s: RESEND_API_KEY or EMAIL_FROM not configured\n", toEmail)
		return nil
	}

	inviteURL := fmt.Sprintf("%s/accept-invite?token=%s", e.appURL, inviteToken)

	html := fmt.Sprintf(`
	<!DOCTYPE html>
	<html>
	<body style="font-family: sans-serif; color: #1a1a1a; max-width: 480px; margin: 0 auto; padding: 32px;">
	<h2 style="margin-bottom: 8px;">Você foi convidado</h2>
	<p style="color: #555; margin-bottom: 24px;">
	Sua conta foi criada. Clique no botão abaixo para definir sua senha e acessar o sistema.
	Este link expira em <strong>%d horas</strong>.
	</p>
	<a href="%s"
	style="display: inline-block; background: #3d7a4f; color: white; text-decoration: none;
	padding: 12px 24px; border-radius: 8px; font-weight: 600;">
	Aceitar convite
	</a>
	<p style="color: #aaa; font-size: 12px; margin-top: 32px;">
	Se você não esperava este e-mail, pode ignorá-lo com segurança.
	</p>
	</body>
	</html>`, inviteExpiry, inviteURL)

	subject := fmt.Sprintf("Você foi convidado para o %s Admin", e.appName)

	payload := resendRequest{
		From:    e.fromAddr,
		To:      []string{toEmail},
		Subject: subject,
		HTML:    html,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshaling email payload: %w", err)
	}

	req, err := http.NewRequest("POST", resendAPIURL, bytes.NewReader(body))
	if err != nil {
		return fmt.Errorf("creating email request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+e.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := emailHTTPClient.Do(req)
	if err != nil {
		return fmt.Errorf("sending email: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		respBody, _ := io.ReadAll(resp.Body)
		return fmt.Errorf("resend API error: status %d, body: %s", resp.StatusCode, string(respBody))
	}

	return nil
}
