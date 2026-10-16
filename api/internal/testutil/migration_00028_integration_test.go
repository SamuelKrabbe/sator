//go:build integration

package testutil

import (
	"testing"

	"github.com/pressly/goose/v3"
)

const lowerEmailIndexCount = `SELECT COUNT(*) FROM pg_indexes WHERE indexname = 'users_email_lower_key'`

func TestMigration00028_IndexesLowerEmailWhenClean(t *testing.T) {
	db := SetupScratchAt(t, 27)
	if _, err := db.Exec(`INSERT INTO users (email, password_hash) VALUES ('a@test.local', 'x'), ('b@test.local', 'x')`); err != nil {
		t.Fatalf("seeding: %v", err)
	}
	if err := goose.UpTo(db, MigrationsDir(), 28); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	if n := scalar[int](t, db, lowerEmailIndexCount); n != 1 {
		t.Fatalf("index count: got %d, want 1", n)
	}
	if _, err := db.Exec(`INSERT INTO users (email, password_hash) VALUES ('A@test.local', 'x')`); err == nil {
		t.Fatal("a case-only duplicate was accepted")
	}
	if err := goose.DownTo(db, MigrationsDir(), 27); err != nil {
		t.Fatalf("migrating down: %v", err)
	}
	if n := scalar[int](t, db, lowerEmailIndexCount); n != 0 {
		t.Fatalf("index survived the down migration: %d", n)
	}
}

func TestMigration00028_SkipsTheIndexOnExistingCollisions(t *testing.T) {
	db := SetupScratchAt(t, 27)
	if _, err := db.Exec(`INSERT INTO users (email, password_hash) VALUES ('dup@test.local', 'x'), ('DUP@test.local', 'x')`); err != nil {
		t.Fatalf("seeding: %v", err)
	}
	if err := goose.UpTo(db, MigrationsDir(), 28); err != nil {
		t.Fatalf("a collision must not fail the migration: %v", err)
	}
	if n := scalar[int](t, db, lowerEmailIndexCount); n != 0 {
		t.Fatalf("index created despite a collision: %d", n)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM users`); n != 2 {
		t.Fatalf("rows were rewritten: %d", n)
	}
}
