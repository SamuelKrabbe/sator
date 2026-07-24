package feedback

import (
	"context"
	"fmt"
	"html"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
)

var categoryLabels = map[Category]string{
	CategoryBug:      "Bug",
	CategoryFeedback: "Sugestão",
	CategoryOther:    "Outro",
}

type EmailService struct {
	resend      *helpers.ResendSender
	apiKey      string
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
		resend:      helpers.NewResendSender(cfg.ResendAPIKey, cfg.EmailTimeout),
		apiKey:      cfg.ResendAPIKey,
		fromAddr:    cfg.EmailFrom,
		supportAddr: cfg.SupportEmail,
		appName:     appName,
	}
}

// SendFeedback emails the support address. Unlike user.EmailService.SendInvite,
// a missing Resend/support configuration is treated as a failure (not a silent
// no-op): the caller has an offline queue-and-retry fallback that depends on
// knowing delivery didn't happen.
func (e *EmailService) SendFeedback(category Category, message, reporter string) error {
	if e.apiKey == "" || e.fromAddr == "" || e.supportAddr == "" {
		return fmt.Errorf("RESEND_API_KEY/EMAIL_FROM/SUPPORT_EMAIL not configured")
	}

	label := categoryLabels[category]
	if label == "" {
		label = string(category)
	}

	body := fmt.Sprintf(`
	<!DOCTYPE html>
	<html>
	<body style="font-family: sans-serif; color: #1a1a1a; max-width: 480px; margin: 0 auto; padding: 32px;">
	<h2 style="margin-bottom: 8px;">Novo feedback: %s</h2>
	<p style="color: #555; margin-bottom: 4px;"><strong>De:</strong> %s</p>
	<p style="color: #1a1a1a; white-space: pre-wrap;">%s</p>
	</body>
	</html>`, html.EscapeString(label), html.EscapeString(reporter), html.EscapeString(message))

	subject := fmt.Sprintf("[%s] Feedback: %s", e.appName, label)

	if err := e.resend.SendHTML(context.Background(), e.fromAddr, e.supportAddr, subject, body); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}
