//go:build integration

package testutil

import (
	"context"
	"testing"
)

func TestSetupConnectsAndMigrates(t *testing.T) {
	pool := Setup(t)
	var one int
	if err := pool.QueryRow(context.Background(), "SELECT 1").Scan(&one); err != nil {
		t.Fatalf("querying test db: %v", err)
	}
	if one != 1 {
		t.Fatalf("expected 1, got %d", one)
	}
}
