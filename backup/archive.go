package main

import (
	"archive/tar"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"

	"filippo.io/age"
)

type object struct {
	key  string
	size int64
	body io.ReadCloser
}

type objectSource interface {
	Keys(ctx context.Context) ([]string, error)
	Get(ctx context.Context, key string) (object, error)
}

// errObjectGone indica um objeto apagado entre a listagem e a leitura.
var errObjectGone = errors.New("object no longer exists")

// writeArchive grava em out um tar cifrado com o dump e os logos, e devolve quantos logos entraram.
func writeArchive(ctx context.Context, out io.Writer, recipients []age.Recipient, dumpPath string, logos objectSource) (int, error) {
	encrypted, err := age.Encrypt(out, recipients...)
	if err != nil {
		return 0, fmt.Errorf("start encryption: %w", err)
	}
	archive := tar.NewWriter(encrypted)

	if err := addDump(archive, dumpPath); err != nil {
		return 0, err
	}
	images, err := addLogos(ctx, archive, logos)
	if err != nil {
		return 0, err
	}

	if err := archive.Close(); err != nil {
		return 0, fmt.Errorf("finish archive: %w", err)
	}
	if err := encrypted.Close(); err != nil {
		return 0, fmt.Errorf("finish encryption: %w", err)
	}
	return images, nil
}

func addDump(archive *tar.Writer, path string) error {
	dump, err := os.Open(path)
	if err != nil {
		return fmt.Errorf("open dump: %w", err)
	}
	defer dump.Close()
	info, err := dump.Stat()
	if err != nil {
		return fmt.Errorf("stat dump: %w", err)
	}
	return addFile(archive, "db.dump", info.Size(), dump)
}

func addLogos(ctx context.Context, archive *tar.Writer, logos objectSource) (int, error) {
	keys, err := logos.Keys(ctx)
	if err != nil {
		return 0, fmt.Errorf("list logos: %w", err)
	}
	// Produção sempre tem logos: lista vazia é nome de bucket errado, não backup bom.
	if len(keys) == 0 {
		return 0, errors.New("list logos: bucket is empty")
	}
	images := 0
	for _, key := range keys {
		logo, err := logos.Get(ctx, key)
		if errors.Is(err, errObjectGone) {
			slog.Warn("logo deleted during the backup", "key", key)
			continue
		}
		if err != nil {
			return 0, fmt.Errorf("read logo %s: %w", key, err)
		}
		err = addFile(archive, "images/"+key, logo.size, logo.body)
		logo.body.Close()
		if err != nil {
			return 0, err
		}
		images++
	}
	return images, nil
}

func addFile(archive *tar.Writer, name string, size int64, body io.Reader) error {
	if err := archive.WriteHeader(&tar.Header{Name: name, Mode: 0o600, Size: size}); err != nil {
		return fmt.Errorf("archive %s: %w", name, err)
	}
	if _, err := io.Copy(archive, body); err != nil {
		return fmt.Errorf("archive %s: %w", name, err)
	}
	return nil
}
