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

// Regression test for finding 5: when TrustProxyHeaders is off (the
// default), X-Forwarded-For must be ignored for rate limiting — otherwise
// rotating that attacker-controlled header on every request resets the
// per-IP login budget and the 10,000-value 4-digit code space becomes
// brute-forceable.
func TestPartnerAuthHandler_Login_IgnoresSpoofedXFFByDefault(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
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

func TestPartnerAuthHandler_Login_TrustsXFFWhenEnabled(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, true) // trustProxyHeaders = true

	sameRemoteAddr := "203.0.113.7:5555"
	var lastStatus int
	for i := 0; i < 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("0000"))
		req.RemoteAddr = sameRemoteAddr
		req.Header.Set("X-Forwarded-For", "10.0.0."+strconv.Itoa(i)) // a new IP each time
		rec := httptest.NewRecorder()
		h.Login(rec, req)
		lastStatus = rec.Code
	}

	// With trustProxy on, each request is attributed to a distinct IP, so
	// the per-IP limiter never trips; the failure is the code lookup (400),
	// not the rate limiter (429).
	if lastStatus == http.StatusTooManyRequests {
		t.Fatalf("expected rotating trusted X-Forwarded-For values to bypass the per-IP limiter, got 429")
	}
}

func TestPartnerAuthHandler_Login_InvalidRequestBody(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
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
	brand := sqlc.GetPartnerBrandByCodeRow{ID: [16]byte{9}, Code: "4242", PartnerIsActive: true}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{"4242": brand}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, false)

	req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("4242"))
	rec := httptest.NewRecorder()
	h.Login(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}

	var setCookies []string
	for _, c := range rec.Result().Cookies() {
		setCookies = append(setCookies, c.Name)
	}
	if len(setCookies) != 2 {
		t.Fatalf("expected auth_token and refresh_token cookies to be set, got %v", setCookies)
	}
}
