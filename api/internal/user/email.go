package user

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
)

type EmailService struct {
	resend   *helpers.ResendSender
	apiKey   string
	fromAddr string
	appName  string
}

func NewEmailService(cfg *config.Config) *EmailService {
	// Dynamic fallback for the App Name
	appName := cfg.AppName
	if appName == "" {
		appName = "Sator"
	}

	return &EmailService{
		resend:   helpers.NewResendSender(cfg.ResendAPIKey, cfg.EmailTimeout),
		apiKey:   cfg.ResendAPIKey,
		fromAddr: cfg.EmailFrom,
		appName:  appName,
	}
}

func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiry int64, appURL string) error {
	// Without a Resend API key/from-address there's nothing to send with —
	// every invite would otherwise fail at the API call, e.g. in any local
	// or test environment that doesn't set these.
	if e.apiKey == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping invite email to %s: RESEND_API_KEY/EMAIL_FROM not configured\n", toEmail)
		return nil
	}

	inviteURL := fmt.Sprintf("%s/accept-invite?token=%s", appURL, inviteToken)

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

	if err := e.resend.SendHTML(context.Background(), e.fromAddr, toEmail, subject, html); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}
