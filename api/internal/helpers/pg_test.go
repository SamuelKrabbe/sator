package helpers

import (
	"errors"
	"fmt"
	"testing"

	"github.com/jackc/pgx/v5/pgconn"
)

func TestIsForeignKeyViolation(t *testing.T) {
	fk := &pgconn.PgError{Code: "23503", ConstraintName: "partner_brands_brand_id_fkey"}
	if !IsForeignKeyViolation(fmt.Errorf("deleting: %w", fk)) {
		t.Fatal("a wrapped 23503 was not recognised")
	}
	if IsForeignKeyViolation(&pgconn.PgError{Code: "23505"}) {
		t.Fatal("a unique violation was taken for a foreign-key one")
	}
}

func TestConstraintName(t *testing.T) {
	err := fmt.Errorf("insert: %w", &pgconn.PgError{Code: "23505", ConstraintName: "partner_brands_code_key"})
	if got := ConstraintName(err); got != "partner_brands_code_key" {
		t.Fatalf("got %q", got)
	}
	if got := ConstraintName(errors.New("plain")); got != "" {
		t.Fatalf("a non-Postgres error named a constraint: %q", got)
	}
}
