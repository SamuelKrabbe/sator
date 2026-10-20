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
	tok, err := s.GenerateAccessToken(Subject{ID: "u1", Type: "user", IsSuperuser: true}, "")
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
	tok, _ := s.GenerateAccessToken(Subject{ID: "u1", Type: "user"}, "")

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
	tok, _ := s.GenerateAccessToken(Subject{ID: "brand1", Type: "partner_brand"}, "")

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

// Date is not a CORS-safelisted response header, and the app reads it to tell a cached
// answer from a fresh one.
func TestCorsMiddleware_ExposesDate(t *testing.T) {
	h := CorsMiddleware([]string{"https://app.example.com"})(newTestHandler())

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	req.Header.Set("Origin", "https://app.example.com")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)

	if got := rec.Header().Get("Access-Control-Expose-Headers"); got != "Date" {
		t.Fatalf("expected Date to be exposed, got %q", got)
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

const (
	adminOrigin = "https://admin.example.com"
	appOrigin   = "https://www.example.com"
)

// Serves a request carrying both sessions and reports whose claims it ran under.
func subjectFor(t *testing.T, s *AuthService, origin string, cookies map[string]string) (int, string) {
	t.Helper()
	var subject string
	inner := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if claims, err := GetClaimsFromContext(r.Context()); err == nil {
			subject = claims.SubjectID
		}
		w.WriteHeader(http.StatusOK)
	})
	h := RequireAuth(s, "staff_token", "brand_token")(inner)

	req := httptest.NewRequest(http.MethodGet, "/", nil)
	if origin != "" {
		req.Header.Set("Origin", origin)
	}
	for _, name := range []string{"staff_token", "brand_token"} {
		if value, ok := cookies[name]; ok {
			req.AddCookie(&http.Cookie{Name: name, Value: value})
		}
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code, subject
}

// admin. and www. are one site, so one browser holds both sessions against the API
// host; the customer app used to run as the staff member signed in next door.
func TestRequireAuth_PicksTheSessionIssuedToTheRequestingOrigin(t *testing.T) {
	s := testAuthService(time.Hour)
	staff, _ := s.GenerateAccessToken(Subject{ID: "staff-1", Type: "user"}, adminOrigin)
	brand, _ := s.GenerateAccessToken(Subject{ID: "brand-1", Type: "partner_brand"}, appOrigin)
	both := map[string]string{"staff_token": staff, "brand_token": brand}

	if code, subject := subjectFor(t, s, appOrigin, both); code != http.StatusOK || subject != "brand-1" {
		t.Fatalf("app request ran as %q (%d), want brand-1", subject, code)
	}
	if code, subject := subjectFor(t, s, adminOrigin, both); code != http.StatusOK || subject != "staff-1" {
		t.Fatalf("admin request ran as %q (%d), want staff-1", subject, code)
	}
}

// With only the other app's session left, the request must 401 so this app
// refreshes its own, not borrow the neighbour's.
func TestRequireAuth_IgnoresASessionIssuedToAnotherOrigin(t *testing.T) {
	s := testAuthService(time.Hour)
	staff, _ := s.GenerateAccessToken(Subject{ID: "staff-1", Type: "user"}, adminOrigin)

	if code, subject := subjectFor(t, s, appOrigin, map[string]string{"staff_token": staff}); code != http.StatusUnauthorized {
		t.Fatalf("got %d as %q, want 401", code, subject)
	}
}

// Tokens minted before the audience existed, and same-origin GETs that send no
// Origin, keep the first-cookie rule.
func TestRequireAuth_FallsBackToTheFirstCookieWithoutAnAudienceMatch(t *testing.T) {
	s := testAuthService(time.Hour)
	legacy, _ := s.GenerateAccessToken(Subject{ID: "staff-1", Type: "user"}, "")
	brand, _ := s.GenerateAccessToken(Subject{ID: "brand-1", Type: "partner_brand"}, appOrigin)

	if code, subject := subjectFor(t, s, adminOrigin, map[string]string{"staff_token": legacy}); code != http.StatusOK || subject != "staff-1" {
		t.Fatalf("legacy token ran as %q (%d), want staff-1", subject, code)
	}
	if code, subject := subjectFor(t, s, "", map[string]string{"staff_token": legacy, "brand_token": brand}); code != http.StatusOK || subject != "staff-1" {
		t.Fatalf("no-Origin request ran as %q (%d), want staff-1", subject, code)
	}
}

// An unusable first cookie must not hide a valid second one.
func TestRequireAuth_SkipsAnInvalidCookie(t *testing.T) {
	s := testAuthService(time.Hour)
	brand, _ := s.GenerateAccessToken(Subject{ID: "brand-1", Type: "partner_brand"}, appOrigin)

	if code, subject := subjectFor(t, s, appOrigin, map[string]string{"staff_token": "garbage", "brand_token": brand}); code != http.StatusOK || subject != "brand-1" {
		t.Fatalf("got %d as %q, want brand-1", code, subject)
	}
}
