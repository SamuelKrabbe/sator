package auth

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func newTestHandler() http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}
}

func TestRequireAuth_MissingCookie(t *testing.T) {
	s := testAuthService(time.Hour)
	h := RequireAuth(s, "auth_token")(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}
}

func TestRequireAuth_InvalidCookie(t *testing.T) {
	s := testAuthService(time.Hour)
	h := RequireAuth(s, "auth_token")(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(&http.Cookie{Name: "auth_token", Value: "garbage"})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", rec.Code)
	}
}

func TestRequireAuth_ValidCookiePutsClaimsInContext(t *testing.T) {
	s := testAuthService(time.Hour)
	tok, err := s.GenerateAccessToken(Subject{ID: "u1", Type: "user", IsSuperuser: true})
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}

	var gotClaims *Claims
	inner := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotClaims, _ = GetClaimsFromContext(r.Context())
		w.WriteHeader(http.StatusOK)
	})
	h := RequireAuth(s, "auth_token")(inner)

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(&http.Cookie{Name: "auth_token", Value: tok})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if gotClaims == nil || gotClaims.SubjectID != "u1" || gotClaims.SubjectType != "user" {
		t.Fatalf("claims not propagated to context, got %+v", gotClaims)
	}
}

func TestRequireSubjectType_Allowed(t *testing.T) {
	s := testAuthService(time.Hour)
	tok, _ := s.GenerateAccessToken(Subject{ID: "u1", Type: "user"})

	h := RequireAuth(s, "auth_token")(RequireSubjectType("user")(newTestHandler()))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(&http.Cookie{Name: "auth_token", Value: tok})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
}

func TestRequireSubjectType_Denied(t *testing.T) {
	s := testAuthService(time.Hour)
	tok, _ := s.GenerateAccessToken(Subject{ID: "brand1", Type: "partner_brand"})

	h := RequireAuth(s, "auth_token")(RequireSubjectType("user")(newTestHandler()))

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.AddCookie(&http.Cookie{Name: "auth_token", Value: tok})
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for wrong subject type, got %d", rec.Code)
	}
}

func TestCorsMiddleware_AllowedOrigin(t *testing.T) {
	h := CorsMiddleware([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Origin", "https://app.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if got := rec.Header().Get("Access-Control-Allow-Origin"); got != "https://app.example.com" {
		t.Fatalf("expected ACAO header echoing origin, got %q", got)
	}
}

func TestCorsMiddleware_DeniedOrigin(t *testing.T) {
	h := CorsMiddleware([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Origin", "https://evil.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for disallowed origin, got %d", rec.Code)
	}
}

func TestCorsMiddleware_Preflight(t *testing.T) {
	h := CorsMiddleware([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodOptions, "/", nil)
	req.Header.Set("Origin", "https://app.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusNoContent {
		t.Fatalf("expected 204 for preflight, got %d", rec.Code)
	}
}

func TestCorsMiddleware_NoOriginPassesThrough(t *testing.T) {
	h := CorsMiddleware([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for same-origin/no-Origin request, got %d", rec.Code)
	}
}

func TestCSRFProtect_SafeMethodPasses(t *testing.T) {
	h := CSRFProtect([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for GET, got %d", rec.Code)
	}
}

func TestCSRFProtect_UnsafeMethodMissingOrigin(t *testing.T) {
	h := CSRFProtect([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodPost, "/", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for POST with no Origin, got %d", rec.Code)
	}
}

func TestCSRFProtect_UnsafeMethodForeignOrigin(t *testing.T) {
	h := CSRFProtect([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodPost, "/", nil)
	req.Header.Set("Origin", "https://evil.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 for POST with foreign Origin, got %d", rec.Code)
	}
}

func TestCSRFProtect_UnsafeMethodAllowedOrigin(t *testing.T) {
	h := CSRFProtect([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodPost, "/", nil)
	req.Header.Set("Origin", "https://app.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for POST with allowed Origin, got %d", rec.Code)
	}
}
