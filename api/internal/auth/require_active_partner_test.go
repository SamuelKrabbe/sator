package auth_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
)

// fakeQuerier implements sqlc.Querier via a nil embed (unimplemented methods
// panic if called, which would fail the test loudly rather than silently).
type fakeQuerier struct {
	sqlc.Querier
	partnerActive bool
}

func (f *fakeQuerier) GetPartnerActiveByBrandID(_ context.Context, _ uuid.UUID) (bool, error) {
	return f.partnerActive, nil
}

func TestRequireActivePartner(t *testing.T) {
	brandID := uuid.New()

	tests := []struct {
		name        string
		subjectType string
		active      bool
		wantStatus  int
		wantCode    string
	}{
		{"active brand passes", partnerauth.SubjectType, true, http.StatusOK, ""},
		{"inactive brand is rejected", partnerauth.SubjectType, false, http.StatusForbidden, "partner_inactive"},
		{"staff session is never checked", userauth.SubjectType, false, http.StatusOK, ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			q := &fakeQuerier{partnerActive: tt.active}
			next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(http.StatusOK)
			})

			claims := &auth.Claims{SubjectID: brandID.String(), SubjectType: tt.subjectType}
			req := httptest.NewRequest("GET", "/whatever", nil).
				WithContext(context.WithValue(context.Background(), auth.ClaimsKey, claims))
			rec := httptest.NewRecorder()

			auth.RequireActivePartner(q)(next).ServeHTTP(rec, req)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if tt.wantCode != "" && !strings.Contains(rec.Body.String(), tt.wantCode) {
				t.Errorf("body %s missing code %q", rec.Body.String(), tt.wantCode)
			}
		})
	}
}
