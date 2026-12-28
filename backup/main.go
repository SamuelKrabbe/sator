// Command backup salva o banco e os logos num arquivo cifrado, num bucket separado, e
// termina. O Railway o executa uma vez por dia.
package main

import (
	"context"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

const (
	// O Railway não mata uma execução travada, e ela bloqueia todas as seguintes.
	runTimeout   = 10 * time.Minute
	emailTimeout = 15 * time.Second
)

func main() {
	now := time.Now().UTC()
	res, err := run(now)
	if err != nil {
		slog.Error("backup failed", "err", err)
	} else {
		// Em stdout: a Railway marca como erro tudo o que sai em stderr, onde o slog escreve.
		fmt.Printf("backup done key=%s bytes=%d tables=%d images=%d\n", res.key, res.size, res.tables, res.images)
	}
	if mailErr := notify(now, res, err); mailErr != nil {
		slog.Error("notification failed", "err", mailErr)
		os.Exit(1)
	}
	if err != nil {
		os.Exit(1)
	}
}

func run(now time.Time) (result, error) {
	cfg, err := loadConfig(os.Getenv)
	if err != nil {
		return result{}, err
	}
	ctx, cancel := context.WithTimeout(context.Background(), runTimeout)
	defer cancel()

	dir, err := os.MkdirTemp("", "backup-")
	if err != nil {
		return result{}, fmt.Errorf("create work dir: %w", err)
	}
	defer os.RemoveAll(dir)

	dumpPath := filepath.Join(dir, "db.dump")
	tables, err := dumpDatabase(ctx, cfg.databaseURL, dumpPath)
	if err != nil {
		return result{}, err
	}

	archivePath := filepath.Join(dir, "backup.tar.age")
	archive, err := os.Create(archivePath)
	if err != nil {
		return result{}, fmt.Errorf("create archive: %w", err)
	}
	images, err := writeArchive(ctx, archive, cfg.recipients, dumpPath, openBucket(cfg.logos))
	if closeErr := archive.Close(); err == nil && closeErr != nil {
		err = fmt.Errorf("close archive: %w", closeErr)
	}
	if err != nil {
		return result{}, err
	}

	key := "sator-" + now.Format("2006-01-02T150405Z") + ".tar.age"
	size, err := openBucket(cfg.backups).put(ctx, key, archivePath)
	if err != nil {
		return result{}, err
	}
	return result{key: key, size: size, tables: tables, images: images}, nil
}

func notify(now time.Time, res result, runErr error) error {
	// Lida mesmo sem e-mail a mandar: uma variável faltando aparece hoje, não na primeira falha.
	cfg, err := loadEmailConfig(os.Getenv)
	if err != nil {
		return err
	}
	subject, text, send := message(now, res, runErr)
	if !send {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), emailTimeout)
	defer cancel()
	return mailer{cfg: cfg, client: http.DefaultClient, url: resendURL}.send(ctx, subject, text)
}
