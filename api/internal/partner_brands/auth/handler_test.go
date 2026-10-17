package partnerauth

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func loginBody(code string) *strings.Reader {
	b, _ := json.Marshal(LoginRequest{Code: code})
	return strings.NewReader(string(b))
}

// bodyError decodes the {"status":..,"error":".."} envelope helpers.WriteError writes.
func bodyError(t *testing.T, rec *httptest.ResponseRecorder) string {
	t.Helper()
	var resp struct {
		Error string `json:"error"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decoding error body %q: %v", rec.Body.String(), err)
	}
	return resp.Error
}

// With TrustProxyHeaders off, X-Forwarded-For must be ignored, or rotating it
// resets the per-IP budget and the 4-digit code space falls.
func TestPartnerAuthHandler_Login_IgnoresSpoofedXFFByDefault(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, false) // trustProxyHeaders = false

	sameRemoteAddr := "203.0.113.7:5555"
	var lastStatus int
	for i := 0; i < 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("0000"))
		req.RemoteAddr = sameRemoteAddr
		// A different spoofed IP on every request — must be ignored.
		req.Header.Set("X-Forwarded-For", "10.0.0."+strconv.Itoa(i))
		rec := httptest.NewRecorder()
		h.Login(rec, req)
		lastStatus = rec.Code
	}

	if lastStatus != http.StatusTooManyRequests {
		t.Fatalf("expected the 6th attempt from the same RemoteAddr to be rate-limited (429) regardless of spoofed X-Forwarded-For, got %d", lastStatus)
	}
}

func TestPartnerAuthHandler_Login_TrustsXRealIPWhenEnabled(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, true) // trustProxyHeaders = true

	sameRemoteAddr := "203.0.113.7:5555"
	var lastStatus int
	for i := 0; i < 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("0000"))
		req.RemoteAddr = sameRemoteAddr
		req.Header.Set("X-Real-IP", "10.0.0."+strconv.Itoa(i)) // a new IP each time
		rec := httptest.NewRecorder()
		h.Login(rec, req)
		lastStatus = rec.Code
	}

	// Distinct IPs never trip the limiter, so the expected failure is the code lookup.
	if lastStatus == http.StatusTooManyRequests {
		t.Fatalf("expected rotating trusted X-Real-IP values to bypass the per-IP limiter, got 429")
	}
}

// Even behind the proxy, the leftmost X-Forwarded-For entry is the client's own claim.
func TestPartnerAuthHandler_Login_IgnoresXFFEvenWhenTrusted(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, true)

	var lastStatus int
	for i := 0; i < 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("0000"))
		req.RemoteAddr = "203.0.113.7:5555"
		req.Header.Set("X-Real-IP", "198.51.100.1")
		req.Header.Set("X-Forwarded-For", "10.0.0."+strconv.Itoa(i)+", 198.51.100.1")
		rec := httptest.NewRecorder()
		h.Login(rec, req)
		lastStatus = rec.Code
	}

	if lastStatus != http.StatusTooManyRequests {
		t.Fatalf("expected the 6th attempt from one X-Real-IP to be rate-limited, got %d", lastStatus)
	}
}

func TestPartnerAuthHandler_Login_InvalidRequestBody(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, false)

	req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", strings.NewReader("{not json"))
	rec := httptest.NewRecorder()
	h.Login(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for malformed body, got %d", rec.Code)
	}
	if got := bodyError(t, rec); got != "invalid request" {
		t.Fatalf("expected generic \"invalid request\" message, got %q", got)
	}
}

func TestPartnerAuthHandler_Login_Success(t *testing.T) {
	brand := sqlc.GetBrandSessionByCodeRow{ID: [16]byte{9}, Code: "4242", PartnerIsActive: true}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{"4242": brand}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, false)

	req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("4242"))
	req.Header.Set("Origin", "https://www.example.com")
	rec := httptest.NewRecorder()
	h.Login(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var setCookies []string
	var access string
	for _, c := range rec.Result().Cookies() {
		setCookies = append(setCookies, c.Name)
		if c.Name == AuthCookieName {
			access = c.Value
		}
	}
	if len(setCookies) != 2 {
		t.Fatalf("expected auth_token and refresh_token cookies to be set, got %v", setCookies)
	}
	// The audience is what keeps this session apart from a staff one in the same browser.
	claims, err := testGenericAuth().ValidateAccessToken(access)
	if err != nil {
		t.Fatalf("ValidateAccessToken: %v", err)
	}
	if len(claims.Audience) != 1 || claims.Audience[0] != "https://www.example.com" {
		t.Fatalf("audience %v, want the login's Origin", claims.Audience)
	}
}
