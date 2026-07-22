package user

import (
	"fmt"
	"mime"
	"net/mail"
	"net/smtp"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
)

type EmailService struct {
	host     string
	port     int
	username string
	password string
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
		host:     cfg.SMTPHost,
		port:     cfg.SMTPPort,
		username: cfg.SMTPUsername,
		password: cfg.SMTPPassword,
		fromAddr: cfg.EmailFrom,
		appURL:   appURL,
		appName:  appName,
	}
}

func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiry int64) error {
	// Without SMTP credentials/from-address there's nothing to authenticate
	// or send with — every invite would otherwise attempt to dial the SMTP
	// server with empty auth and fail there instead, e.g. in any local or
	// test environment that doesn't set these.
	if e.host == "" || e.username == "" || e.password == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping invite email to %s: SMTP_HOST/SMTP_USERNAME/SMTP_PASSWORD/EMAIL_FROM not configured\n", toEmail)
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

	from, err := mail.ParseAddress(e.fromAddr)
	if err != nil {
		return fmt.Errorf("parsing from address: %w", err)
	}

	var msg strings.Builder
	msg.WriteString(fmt.Sprintf("From: %s\r\n", e.fromAddr))
	msg.WriteString(fmt.Sprintf("To: %s\r\n", toEmail))
	msg.WriteString(fmt.Sprintf("Subject: %s\r\n", mime.QEncoding.Encode("UTF-8", subject)))
	msg.WriteString("MIME-Version: 1.0\r\n")
	msg.WriteString("Content-Type: text/html; charset=\"UTF-8\"\r\n")
	msg.WriteString("\r\n")
	msg.WriteString(html)

	auth := smtp.PlainAuth("", e.username, e.password, e.host)
	addr := fmt.Sprintf("%s:%d", e.host, e.port)

	if err := smtp.SendMail(addr, auth, from.Address, []string{toEmail}, []byte(msg.String())); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}
