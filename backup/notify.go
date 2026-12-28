package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"
)

const resendURL = "https://api.resend.com/emails"

type mailer struct {
	cfg    emailConfig
	client *http.Client
	url    string
}

type result struct {
	key    string
	size   int64
	tables int
	images int
}

func (m mailer) send(ctx context.Context, subject, text string) error {
	payload, err := json.Marshal(map[string]any{
		"from": m.cfg.from, "to": []string{m.cfg.to}, "subject": subject, "text": text,
	})
	if err != nil {
		return fmt.Errorf("marshal email: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, m.url, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("build email request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+m.cfg.apiKey)

	res, err := m.client.Do(req)
	if err != nil {
		return fmt.Errorf("send email: %w", err)
	}
	defer res.Body.Close()
	if res.StatusCode >= 300 {
		body, _ := io.ReadAll(io.LimitReader(res.Body, 1<<10))
		return fmt.Errorf("send email: status %d: %s", res.StatusCode, body)
	}
	return nil
}

// message decide o e-mail do dia. O do dia 1º prova que o agendamento ainda roda: um
// job que nunca começa não tem como avisar que falhou.
func message(now time.Time, res result, err error) (subject, text string, send bool) {
	day := now.Format("02/01/2006")
	if err != nil {
		return "Backup do Sator FALHOU em " + day,
			fmt.Sprintf("O backup de %s não foi concluído.\n\nErro: %v\n\nO próximo tenta de novo amanhã. O que fazer: backup/README.md, seção \"Se falhar\".\n", day, err),
			true
	}
	if now.Day() != 1 {
		return "", "", false
	}
	return "Backup do Sator em dia: baixe a cópia do mês",
		fmt.Sprintf("O backup automático está funcionando.\n\nArquivo: %s\nTamanho: %.1f MB\nTabelas: %d\nImagens: %d\n\nBaixe este arquivo do bucket e guarde fora da Cloudflare. Se este e-mail não chegar no dia 1º, o backup parou.\n",
			res.key, float64(res.size)/(1<<20), res.tables, res.images),
		true
}
