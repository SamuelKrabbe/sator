package main

import (
	"errors"
	"fmt"
	"strings"

	"filippo.io/age"
)

type bucketConfig struct {
	endpoint, accessKey, secretKey, bucket string
}

type emailConfig struct {
	apiKey, from, to string
}

type config struct {
	databaseURL string
	logos       bucketConfig
	backups     bucketConfig
	recipients  []age.Recipient
}

// requireEnv lê todas as variáveis de uma vez, para o erro listar tudo o que falta.
func requireEnv(getenv func(string) string, names ...string) (map[string]string, error) {
	values := make(map[string]string, len(names))
	var missing []string
	for _, name := range names {
		value := strings.TrimSpace(getenv(name))
		if value == "" {
			missing = append(missing, name)
		}
		values[name] = value
	}
	if len(missing) > 0 {
		return nil, fmt.Errorf("missing environment variables: %s", strings.Join(missing, ", "))
	}
	return values, nil
}

// loadEmailConfig é separado de loadConfig para um erro de configuração ainda virar e-mail.
func loadEmailConfig(getenv func(string) string) (emailConfig, error) {
	env, err := requireEnv(getenv, "RESEND_API_KEY", "EMAIL_FROM", "BACKUP_EMAIL_TO")
	if err != nil {
		return emailConfig{}, err
	}
	return emailConfig{apiKey: env["RESEND_API_KEY"], from: env["EMAIL_FROM"], to: env["BACKUP_EMAIL_TO"]}, nil
}

func loadConfig(getenv func(string) string) (config, error) {
	env, err := requireEnv(getenv,
		"DATABASE_URL", "STORAGE_ENDPOINT",
		"LOGOS_BUCKET", "LOGOS_ACCESS_KEY", "LOGOS_SECRET_KEY",
		"BACKUP_BUCKET", "BACKUP_ACCESS_KEY", "BACKUP_SECRET_KEY",
		"BACKUP_AGE_RECIPIENTS",
	)
	if err != nil {
		return config{}, err
	}
	if env["BACKUP_BUCKET"] == env["LOGOS_BUCKET"] {
		return config{}, errors.New("BACKUP_BUCKET must not be the logos bucket")
	}

	// ParseRecipients só aceita chave pública e não repete a linha recusada no erro.
	recipients, err := age.ParseRecipients(strings.NewReader(strings.ReplaceAll(env["BACKUP_AGE_RECIPIENTS"], ",", "\n")))
	if err != nil {
		return config{}, fmt.Errorf("BACKUP_AGE_RECIPIENTS: %w", err)
	}

	return config{
		databaseURL: env["DATABASE_URL"],
		logos:       bucketConfig{env["STORAGE_ENDPOINT"], env["LOGOS_ACCESS_KEY"], env["LOGOS_SECRET_KEY"], env["LOGOS_BUCKET"]},
		backups:     bucketConfig{env["STORAGE_ENDPOINT"], env["BACKUP_ACCESS_KEY"], env["BACKUP_SECRET_KEY"], env["BACKUP_BUCKET"]},
		recipients:  recipients,
	}, nil
}
