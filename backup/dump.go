package main

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os/exec"
	"strings"
)

// dumpDatabase grava o banco em path e devolve quantas tabelas o dump carrega.
func dumpDatabase(ctx context.Context, databaseURL, path string) (int, error) {
	if _, err := runTool(ctx, "pg_dump", "--format=custom", "--file="+path, "--dbname="+databaseURL); err != nil {
		return 0, err
	}
	toc, err := runTool(ctx, "pg_restore", "--list", path)
	if err != nil {
		return 0, err
	}
	return countTables(toc)
}

func runTool(ctx context.Context, name string, args ...string) (string, error) {
	var stdout, stderr bytes.Buffer
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("%s: %w: %s", name, err, strings.TrimSpace(stderr.String()))
	}
	return stdout.String(), nil
}

// countTables lê o índice do dump; um dump sem dados não pode passar por backup bom.
func countTables(toc string) (int, error) {
	tables := 0
	for line := range strings.Lines(toc) {
		if strings.Contains(line, " TABLE DATA ") {
			tables++
		}
	}
	if tables == 0 {
		return 0, errors.New("dump carries no table data")
	}
	return tables, nil
}
