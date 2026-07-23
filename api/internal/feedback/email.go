package feedback

import (
	"fmt"
	"html"
	"mime"
	"net/mail"
	"net/smtp"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
)

var categoryLabels = map[Category]string{
	CategoryBug:      "Bug",
	CategoryFeedback: "Sugestão",
	CategoryOther:    "Outro",
}

type EmailService struct {
	host        string
	port        int
	username    string
	password    string
	fromAddr    string
	supportAddr string
	appName     string
}

func NewEmailService(cfg *config.Config) *EmailService {
	appName := cfg.AppName
	if appName == "" {
		appName = "Sator"
	}

	return &EmailService{
		host:        cfg.SMTPHost,
		port:        cfg.SMTPPort,
		username:    cfg.SMTPUsername,
		password:    cfg.SMTPPassword,
		fromAddr:    cfg.EmailFrom,
		supportAddr: cfg.SupportEmail,
		appName:     appName,
	}
}

// SendFeedback emails the support address. Unlike user.EmailService.SendInvite,
// a missing SMTP/support configuration is treated as a failure (not a silent
// no-op): the caller has an offline queue-and-retry fallback that depends on
// knowing delivery didn't happen.
func (e *EmailService) SendFeedback(category Category, message, reporter string) error {
	if e.host == "" || e.username == "" || e.password == "" || e.fromAddr == "" || e.supportAddr == "" {
		return fmt.Errorf("SMTP_HOST/SMTP_USERNAME/SMTP_PASSWORD/EMAIL_FROM/SUPPORT_EMAIL not configured")
	}

	label := categoryLabels[category]
	if label == "" {
		label = string(category)
	}

	html := fmt.Sprintf(`
	<!DOCTYPE html>
	<html>
	<body style="font-family: sans-serif; color: #1a1a1a; max-width: 480px; margin: 0 auto; padding: 32px;">
	<h2 style="margin-bottom: 8px;">Novo feedback: %s</h2>
	<p style="color: #555; margin-bottom: 4px;"><strong>De:</strong> %s</p>
	<p style="color: #1a1a1a; white-space: pre-wrap;">%s</p>
	</body>
	</html>`, html.EscapeString(label), html.EscapeString(reporter), html.EscapeString(message))

	subject := fmt.Sprintf("[%s] Feedback: %s", e.appName, label)

	from, err := mail.ParseAddress(e.fromAddr)
	if err != nil {
		return fmt.Errorf("parsing from address: %w", err)
	}

	var msg strings.Builder
	msg.WriteString(fmt.Sprintf("From: %s\r\n", e.fromAddr))
	msg.WriteString(fmt.Sprintf("To: %s\r\n", e.supportAddr))
	msg.WriteString(fmt.Sprintf("Subject: %s\r\n", mime.QEncoding.Encode("UTF-8", subject)))
	msg.WriteString("MIME-Version: 1.0\r\n")
	msg.WriteString("Content-Type: text/html; charset=\"UTF-8\"\r\n")
	msg.WriteString("\r\n")
	msg.WriteString(html)

	auth := smtp.PlainAuth("", e.username, e.password, e.host)
	addr := fmt.Sprintf("%s:%d", e.host, e.port)

	if err := smtp.SendMail(addr, auth, from.Address, []string{e.supportAddr}, []byte(msg.String())); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}
