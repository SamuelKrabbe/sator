// Package testutil is the integration harness: real Postgres, migrations, per-test
// truncation. It skips config.LoadConfig, which fails on an unset JWT_SECRET.
package testutil

import (
	"context"
	"database/sql"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/joho/godotenv"
	"github.com/pressly/goose/v3"
)

// migrationsDir resolves internal/db/migrations relative to this file, so
// it's correct regardless of which package's directory `go test` runs in.
func migrationsDir() string {
	_, file, _, _ := runtime.Caller(0)
	return filepath.Join(filepath.Dir(file), "..", "db", "migrations")
}

// go test runs each package in its own directory, so the module root's .env has to
// be found by walking up to go.mod.
func loadRepoEnv() {
	dir, err := os.Getwd()
	if err != nil {
		return
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			_ = godotenv.Load(filepath.Join(dir, ".env"))
			return
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return
		}
		dir = parent
	}
}

func getenvOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

// TEST_DATABASE_URL wins; otherwise the POSTGRES_* variables with "_test" appended,
// so this can never touch the dev database.
func testDSN() string {
	if v := os.Getenv("TEST_DATABASE_URL"); v != "" {
		return v
	}

	loadRepoEnv()

	sslmode := "disable"
	if s := os.Getenv("POSTGRES_SSL"); s == "true" || s == "1" {
		sslmode = "require"
	}

	u := &url.URL{
		Scheme: "postgres",
		User: url.UserPassword(
			getenvOr("POSTGRES_USER", "postgres"),
			os.Getenv("POSTGRES_PASSWORD"),
		),
		Host: fmt.Sprintf("%s:%s", getenvOr("POSTGRES_HOST", "localhost"), getenvOr("POSTGRES_PORT", "5432")),
		Path: getenvOr("POSTGRES_DB", "app_db") + "_test",
	}
	q := u.Query()
	q.Set("sslmode", sslmode)
	u.RawQuery = q.Encode()

	return u.String()
}

// tablesToTruncate lists every table with row data, in no particular order
// — CASCADE handles FK dependencies regardless of order.
var tablesToTruncate = []string{
	"login_analytics_events",
	"refresh_tokens",
	"events",
	"cultivar_details",
	"cultivars",
	"partner_brands",
	"partners",
	"images",
	"users",
}

// Skips rather than fails when Postgres is unreachable, so plain go test ./... stays
// green without a database.
func Setup(t *testing.T) *pgxpool.Pool {
	t.Helper()
	dsn := testDSN()

	sqlDB, err := sql.Open("pgx", dsn)
	if err != nil {
		t.Skipf("integration test database unavailable: %v", err)
	}
	defer sqlDB.Close()

	if err := sqlDB.Ping(); err != nil {
		t.Skipf("integration test database unavailable: %v", err)
	}

	goose.SetDialect("postgres")
	if err := goose.Up(sqlDB, migrationsDir()); err != nil {
		t.Fatalf("running migrations: %v", err)
	}

	pool, err := pgxpool.New(context.Background(), dsn)
	if err != nil {
		t.Fatalf("connecting pool: %v", err)
	}
	t.Cleanup(pool.Close)

	truncateAll(t, pool)

	return pool
}

func truncateAll(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	stmt := "TRUNCATE TABLE "
	for i, tbl := range tablesToTruncate {
		if i > 0 {
			stmt += ", "
		}
		stmt += tbl
	}
	stmt += " RESTART IDENTITY CASCADE"

	if _, err := pool.Exec(context.Background(), stmt); err != nil {
		t.Fatalf("truncating tables: %v", err)
	}
}
