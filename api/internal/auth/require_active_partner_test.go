package auth_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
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
	partnerActive     bool
	sessionsRevokedAt *time.Time
}

func (f *fakeQuerier) GetBrandSessionGuardByID(_ context.Context, _ uuid.UUID) (sqlc.GetBrandSessionGuardByIDRow, error) {
	return sqlc.GetBrandSessionGuardByIDRow{
		IsActive:          f.partnerActive,
		SessionsRevokedAt: f.sessionsRevokedAt,
	}, nil
}

func TestRequireActivePartner(t *testing.T) {
	brandID := uuid.New()
	now := time.Now().Truncate(time.Second)
	earlier := now.Add(-time.Hour)
	later := now.Add(time.Hour)

	tests := []struct {
		name        string
		subjectType string
		active      bool
		revokedAt   *time.Time
		issuedAt    time.Time
		wantStatus  int
		wantCode    string
	}{
		{"active brand passes", partnerauth.SubjectType, true, nil, now, http.StatusOK, ""},
		{"inactive brand is rejected", partnerauth.SubjectType, false, nil, now, http.StatusForbidden, "partner_inactive"},
		{"staff session is never checked", userauth.SubjectType, false, nil, now, http.StatusOK, ""},
		{"token older than the revoke is rejected", partnerauth.SubjectType, true, &now, earlier, http.StatusForbidden, "sessions_revoked"},
		{"token minted after the revoke passes", partnerauth.SubjectType, true, &now, later, http.StatusOK, ""},
		// iat is second-precision and the stored stamp is truncated to match, so the
		// sign-in that follows a revoke inside the same second must survive.
		{"token minted in the revoke's own second passes", partnerauth.SubjectType, true, &now, now, http.StatusOK, ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			q := &fakeQuerier{partnerActive: tt.active, sessionsRevokedAt: tt.revokedAt}
			next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(http.StatusOK)
			})

			claims := &auth.Claims{
				SubjectID:        brandID.String(),
				SubjectType:      tt.subjectType,
				RegisteredClaims: jwt.RegisteredClaims{IssuedAt: jwt.NewNumericDate(tt.issuedAt)},
			}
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

// A session with no iat cannot be proven to predate the revoke, and a brand
// session is reachable with a guessed 4-digit code: fail closed.
func TestRequireActivePartnerRejectsTokenWithoutIssuedAt(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	q := &fakeQuerier{partnerActive: true, sessionsRevokedAt: &now}
	next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	claims := &auth.Claims{SubjectID: uuid.New().String(), SubjectType: partnerauth.SubjectType}
	req := httptest.NewRequest("GET", "/whatever", nil).
		WithContext(context.WithValue(context.Background(), auth.ClaimsKey, claims))
	rec := httptest.NewRecorder()

	auth.RequireActivePartner(q)(next).ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d", rec.Code, http.StatusForbidden)
	}
	if !strings.Contains(rec.Body.String(), "sessions_revoked") {
		t.Errorf("body %s missing code %q", rec.Body.String(), "sessions_revoked")
	}
}
