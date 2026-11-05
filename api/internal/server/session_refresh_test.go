package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/jackc/pgx/v5"
)

type refreshStore struct{ revokedAll int }

func (s *refreshStore) CreateRefreshToken(context.Context, string, string, string, time.Time) error {
	return nil
}
func (s *refreshStore) GetRefreshTokenByHash(context.Context, string) (auth.RefreshTokenRecord, error) {
	return auth.RefreshTokenRecord{SubjectID: "3f2c1f0e-8a52-4a67-9a53-7a1f5f1f6c11", SubjectType: "partner_brand"}, nil
}
func (s *refreshStore) DeleteRefreshTokenByHash(context.Context, string) error { return nil }
func (s *refreshStore) DeleteRefreshTokensBySubject(context.Context, string, string) error {
	s.revokedAll++
	return nil
}

type refreshResolver struct{}

func (refreshResolver) ResolveSubject(_ context.Context, id, typ string) (auth.Subject, error) {
	return auth.Subject{ID: id, Type: typ}, nil
}

func refreshWith(t *testing.T, check func(context.Context, string) error) (*httptest.ResponseRecorder, *refreshStore) {
	t.Helper()
	store := &refreshStore{}
	svc := auth.NewAuthService(store, refreshResolver{}, &config.Config{
		JWTSecret: "unit-test-secret-value-at-least-32-bytes", JWTExpiration: time.Minute, RefreshTokenExpiration: time.Hour,
	})
	req := httptest.NewRequest(http.MethodPost, "/auth/brand/refresh", nil)
	req.AddCookie(&http.Cookie{Name: "refresh", Value: "raw"})
	rec := httptest.NewRecorder()
	(&Server{}).handleSessionRefresh(svc, "refresh", "access", check)(rec, req)
	return rec, store
}

// Falha de banco não é veredito sobre o vendedor: um 403 mais um revoke desconecta todo aparelho.
func TestSessionRefresh_ADatabaseFailureAnswers500AndRevokesNothing(t *testing.T) {
	rec, store := refreshWith(t, func(context.Context, string) error { return errors.New("connection reset") })
	if rec.Code != http.StatusInternalServerError {
		t.Fatalf("a failed lookup must answer 500, got %d", rec.Code)
	}
	if store.revokedAll != 0 {
		t.Fatalf("a failed lookup must revoke nothing, revoked %d time(s)", store.revokedAll)
	}
	// O token antigo já foi rotacionado, então o cliente precisa receber o novo ou o retry vira 401.
	var refresh *http.Cookie
	for _, c := range rec.Result().Cookies() {
		if c.Name == "refresh" {
			refresh = c
		}
	}
	if refresh == nil || refresh.Value == "" {
		t.Fatal("a failed lookup must still hand back the rotated refresh token")
	}
}

func TestSessionRefresh_AnInactiveSellerIs403AndRevokesEveryDevice(t *testing.T) {
	rec, store := refreshWith(t, func(context.Context, string) error { return myerrors.ErrPartnerInactive })
	if rec.Code != http.StatusForbidden {
		t.Fatalf("an inactive seller must answer 403, got %d", rec.Code)
	}
	if store.revokedAll != 1 {
		t.Fatalf("an inactive seller must be revoked on every device, got %d revoke(s)", store.revokedAll)
	}
}

func TestSellerActiveCheck(t *testing.T) {
	dbErr := errors.New("timeout")
	cases := map[string]struct {
		active   bool
		err      error
		inactive bool
		failure  bool
	}{
		"active":         {active: true},
		"deactivated":    {active: false, inactive: true},
		"code is gone":   {err: pgx.ErrNoRows, inactive: true},
		"database error": {err: dbErr, failure: true},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			got := sellerActiveCheck(tc.active, tc.err)
			if gotInactive := errors.Is(got, myerrors.ErrPartnerInactive); gotInactive != tc.inactive {
				t.Fatalf("inactive: want %v, got %v (%v)", tc.inactive, gotInactive, got)
			}
			if tc.failure && !errors.Is(got, dbErr) {
				t.Fatalf("a database error must be wrapped, got %v", got)
			}
			if !tc.inactive && !tc.failure && got != nil {
				t.Fatalf("want nil, got %v", got)
			}
		})
	}
}
