// Package testutil provides shared plumbing for integration tests
// (build tag "integration"): a real Postgres connection, migrations, and
// per-test table truncation. It intentionally does NOT go through
// config.LoadConfig — that fails startup when JWT_SECRET is unset/short,
// which has nothing to do with whether a test database is reachable.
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

// loadRepoEnv finds the api/ module root (by walking up to its go.mod) and
// loads its .env there, mirroring what config.LoadConfig does when the
// process's working directory is the module root — which it isn't during
// `go test`, since each package runs with its own directory as cwd.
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

// testDSN builds the integration test database's connection string.
// TEST_DATABASE_URL wins if set; otherwise it's derived from the same
// POSTGRES_* variables the server itself uses, with "_test" appended to
// the database name so this never touches the dev database.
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

// Setup connects to the integration test database, applies migrations, and
// truncates every table so each test starts from a clean slate. It skips
// (not fails) the calling test when the database is unreachable, so the
// default `go test ./...` stays green in environments without Postgres.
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
