package user

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
)

const resendAPIURL = "https://api.resend.com/emails"

type EmailService struct {
	apiKey   string
	fromAddr string
	appURL   string
	cfg      *config.Config
}

func NewEmailService(cfg *config.Config) *EmailService {
	appURL := cfg.AppURL

	if cfg.IsDev {
		appURL = cfg.DevURL
	}

	return &EmailService{
		apiKey:   cfg.ResendAPIKey,
		fromAddr: cfg.EmailFrom,
		appURL:   appURL,
	}
}

type resendRequest struct {
	From    string   `json:"from"`
	To      []string `json:"to"`
	Subject string   `json:"subject"`
	HTML    string   `json:"html"`
}

func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiry int64) error {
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

	payload := resendRequest{
		From:    e.fromAddr,
		To:      []string{toEmail},
		Subject: "Você foi convidado para o Calculadora SPV Admin",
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

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return fmt.Errorf("sending email: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		return fmt.Errorf("resend API error: status %d", resp.StatusCode)
	}

	return nil
}
