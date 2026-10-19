//go:build integration

package server

import (
	"net/http"
	"strings"
	"testing"
)

func TestLegalAcceptance_StoresTheDocumentHash(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)
	hash := strings.Repeat("ab", 32)

	for name, body := range map[string]map[string]any{
		"no hash":        {"document_version": "2026-10-19"},
		"uppercase hash": {"document_version": "2026-10-19", "document_hash": strings.ToUpper(hash)},
		"short hash":     {"document_version": "2026-10-19", "document_hash": hash[:63]},
	} {
		if resp, _ := e.doJSON(t, owner, http.MethodPost, "/legal/acceptance", body); resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("%s: want 400, got %d", name, resp.StatusCode)
		}
	}

	resp, body := e.doJSON(t, owner, http.MethodPost, "/legal/acceptance",
		map[string]any{"document_version": "2026-10-19", "document_hash": hash})
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("accepting: %d %s", resp.StatusCode, body.Error)
	}
	// The first acceptance is the record: a later hash for the same version does not replace it.
	resp, _ = e.doJSON(t, owner, http.MethodPost, "/legal/acceptance",
		map[string]any{"document_version": "2026-10-19", "document_hash": strings.Repeat("cd", 32)})
	if resp.StatusCode != http.StatusNoContent {
		t.Fatalf("re-accepting: %d", resp.StatusCode)
	}

	resp, body = e.doJSON(t, owner, http.MethodGet, "/legal/acceptance/2026-10-19", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("reading the acceptance: %d %s", resp.StatusCode, body.Error)
	}
	got := mustField[struct {
		DocumentHash *string `json:"document_hash"`
	}](t, body.Data)
	if got.DocumentHash == nil || *got.DocumentHash != hash {
		t.Fatalf("want the first hash %s, got %v", hash, got.DocumentHash)
	}
}
