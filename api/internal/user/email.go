package user

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/emailtext"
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

// renderEmailHTML is the shared shell for every admin-triggered transactional
// email (invite, password reset): a heading, a body paragraph, a single CTA
// button, and a small-print footer. Extracted so the two flows don't each
// hand-duplicate the same markup across three languages.
func renderEmailHTML(heading, body, buttonLabel, buttonURL, footer string) string {
	return fmt.Sprintf(`
	<!DOCTYPE html>
	<html>
	<body style="font-family: sans-serif; color: #1a1a1a; max-width: 480px; margin: 0 auto; padding: 32px;">
	<h2 style="margin-bottom: 8px;">%s</h2>
	<p style="color: #555; margin-bottom: 24px;">%s</p>
	<a href="%s"
	style="display: inline-block; background: #3d7a4f; color: white; text-decoration: none;
	padding: 12px 24px; border-radius: 8px; font-weight: 600;">
	%s
	</a>
	<p style="color: #aaa; font-size: 12px; margin-top: 32px;">%s</p>
	</body>
	</html>`, heading, body, buttonURL, buttonLabel, footer)
}

func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiryHours int64, appURL, lang string) error {
	// Without a Resend API key/from-address there's nothing to send with —
	// every invite would otherwise fail at the API call, e.g. in any local
	// or test environment that doesn't set these.
	if e.apiKey == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping invite email to %s: RESEND_API_KEY/EMAIL_FROM not configured\n", toEmail)
		return nil
	}

	text := emailtext.Invite(lang)
	inviteURL := fmt.Sprintf("%s/accept-invite?token=%s", appURL, inviteToken)
	body := fmt.Sprintf(text.Body, inviteExpiryHours)
	subject := fmt.Sprintf(text.Subject, e.appName)
	html := renderEmailHTML(text.Heading, body, text.ButtonLabel, inviteURL, text.Footer)

	if err := e.resend.SendHTML(context.Background(), e.fromAddr, toEmail, subject, html); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}

func (e *EmailService) SendPasswordReset(toEmail, resetToken string, expiryHours int64, appURL, lang string) error {
	if e.apiKey == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping password reset email to %s: RESEND_API_KEY/EMAIL_FROM not configured\n", toEmail)
		return nil
	}

	text := emailtext.PasswordReset(lang)
	resetURL := fmt.Sprintf("%s/reset-password?token=%s", appURL, resetToken)
	body := fmt.Sprintf(text.Body, expiryHours)
	subject := fmt.Sprintf(text.Subject, e.appName)
	html := renderEmailHTML(text.Heading, body, text.ButtonLabel, resetURL, text.Footer)

	if err := e.resend.SendHTML(context.Background(), e.fromAddr, toEmail, subject, html); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}
