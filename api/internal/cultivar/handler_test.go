package cultivar

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

// ServeMux prefers the more specific pattern, so /cultivars/species must beat
// /cultivars/{id}; registered {id} first so a regression shows up here.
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
