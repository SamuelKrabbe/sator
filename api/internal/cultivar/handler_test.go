package cultivar

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// Go 1.22's ServeMux prefers the more specific pattern regardless of
// registration order, so the literal "/cultivars/species" must win over
// "/cultivars/{id}". Registered here in the order most likely to expose a
// regression ({id} first) so a future mux change can't silently make the
// species route fall through to "invalid id format".
func TestListSpeciesRouteBeatsCultivarByIDPattern(t *testing.T) {
	h := NewCultivarHandler(nil)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /cultivars/{id}", h.GetCultivarByID)
	mux.HandleFunc("GET /cultivars/species", h.ListSpecies)

	req := httptest.NewRequest(http.MethodGet, "/cultivars/species", nil)
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 from ListSpecies, got %d body %q", rec.Code, rec.Body.String())
	}
}
