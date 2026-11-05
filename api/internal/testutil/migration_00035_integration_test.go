//go:build integration

package testutil

import (
	"testing"

	"github.com/pressly/goose/v3"
)

// Linhas enviadas antes da chave existir não têm como ser pareadas, então cada uma fica como cotação própria.
func TestMigration00035_BackfillsEachRowAsItsOwnQuote(t *testing.T) {
	db := SetupScratchAt(t, 34)
	if _, err := db.Exec(`
		INSERT INTO negotiations (id, code, partner_name, brand_name, kind, delivery, format, currency, client_name, delivered_at)
		VALUES ('00000000-0000-0000-0000-000000000001', '1111', 'p', 'b', 'calculation', 'shared', 'pdf', 'BRL', 'Ana', NOW()),
		       ('00000000-0000-0000-0000-000000000002', '1111', 'p', 'b', 'calculation', 'copied', 'summary', 'BRL', '', NOW())`,
	); err != nil {
		t.Fatalf("seeding: %v", err)
	}
	if err := goose.UpTo(db, MigrationsDir(), 35); err != nil {
		t.Fatalf("migrating up: %v", err)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM negotiations WHERE quote_key = id::text`); n != 2 {
		t.Fatalf("backfilled rows: got %d, want 2", n)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM negotiation_quotes WHERE sends = 1`); n != 2 {
		t.Fatalf("quotes: got %d, want 2 single-send quotes", n)
	}
	if err := goose.DownTo(db, MigrationsDir(), 34); err != nil {
		t.Fatalf("migrating down: %v", err)
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'negotiations' AND column_name = 'quote_key'`); n != 0 {
		t.Fatal("quote_key survived the down migration")
	}
	if n := scalar[int](t, db, `SELECT COUNT(*) FROM information_schema.views WHERE table_name = 'negotiation_quotes'`); n != 0 {
		t.Fatal("the view survived the down migration")
	}
}
