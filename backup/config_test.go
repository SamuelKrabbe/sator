package main

import (
	"maps"
	"strings"
	"testing"
)

func validEnv(t *testing.T) map[string]string {
	t.Helper()
	return map[string]string{
		"DATABASE_URL":          "postgresql://u:p@db/x",
		"STORAGE_ENDPOINT":      "https://r2.example",
		"LOGOS_BUCKET":          "logos",
		"LOGOS_ACCESS_KEY":      "lk",
		"LOGOS_SECRET_KEY":      "ls",
		"BACKUP_BUCKET":         "backups",
		"BACKUP_ACCESS_KEY":     "bk",
		"BACKUP_SECRET_KEY":     "bs",
		"BACKUP_AGE_RECIPIENTS": newIdentity(t).Recipient().String() + "," + newIdentity(t).Recipient().String(),
		"RESEND_API_KEY":        "rk",
		"EMAIL_FROM":            "Sator <a@example.com>",
		"BACKUP_EMAIL_TO":       "b@example.com",
	}
}

func lookup(env map[string]string) func(string) string {
	return func(k string) string { return env[k] }
}

func TestLoadConfig_ReadsEveryRecipientAndKeepsTheBucketsApart(t *testing.T) {
	cfg, err := loadConfig(lookup(validEnv(t)))
	if err != nil {
		t.Fatal(err)
	}
	if len(cfg.recipients) != 2 {
		t.Errorf("recipients = %d, want 2", len(cfg.recipients))
	}
	if cfg.logos != (bucketConfig{"https://r2.example", "lk", "ls", "logos"}) {
		t.Errorf("logos = %+v", cfg.logos)
	}
	if cfg.backups != (bucketConfig{"https://r2.example", "bk", "bs", "backups"}) {
		t.Errorf("backups = %+v", cfg.backups)
	}
}

func TestLoadConfig_NamesEveryMissingVariable(t *testing.T) {
	env := validEnv(t)
	delete(env, "DATABASE_URL")
	env["BACKUP_BUCKET"] = "  "

	_, err := loadConfig(lookup(env))
	if err == nil || !strings.Contains(err.Error(), "DATABASE_URL") || !strings.Contains(err.Error(), "BACKUP_BUCKET") {
		t.Errorf("err = %v", err)
	}
}

func TestLoadConfig_RefusesAPrivateKeyWithoutPrintingIt(t *testing.T) {
	secret := newIdentity(t).String()
	env := validEnv(t)
	env["BACKUP_AGE_RECIPIENTS"] = secret

	_, err := loadConfig(lookup(env))
	if err == nil {
		t.Fatal("private key accepted")
	}
	if strings.Contains(err.Error(), secret) {
		t.Error("error leaks the private key")
	}
}

func TestLoadConfig_RefusesOneBucketForBoth(t *testing.T) {
	env := validEnv(t)
	env["BACKUP_BUCKET"] = env["LOGOS_BUCKET"]
	if _, err := loadConfig(lookup(env)); err == nil {
		t.Error("same bucket accepted")
	}
}

func TestLoadEmailConfig(t *testing.T) {
	env := validEnv(t)
	got, err := loadEmailConfig(lookup(env))
	if err != nil || got != (emailConfig{"rk", "Sator <a@example.com>", "b@example.com"}) {
		t.Errorf("got %+v, %v", got, err)
	}
	broken := maps.Clone(env)
	delete(broken, "BACKUP_EMAIL_TO")
	if _, err := loadEmailConfig(lookup(broken)); err == nil || !strings.Contains(err.Error(), "BACKUP_EMAIL_TO") {
		t.Errorf("err = %v", err)
	}
}
