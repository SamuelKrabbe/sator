package userauth

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// forgotPasswordBody builds a request body that passes ParseJSON's
// struct-tag validation (email format, httpurl format) — AppURL must still
// separately match config.AllowedInviteOrigins (testConfig() allows
// https://admin.example.com), which is what actually distinguishes a
// registered/unregistered email from a rejected origin.
func forgotPasswordBody(email string) *strings.Reader {
	b, _ := json.Marshal(ForgotPasswordRequest{
		Email:  email,
		AppURL: "https://admin.example.com",
		Lang:   "en",
	})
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

// TestForgotPasswordHandler_UnregisteredAndRegisteredEmailsRespondIdentically
// is the core enumeration-safety contract for this handler: an attacker
// probing the endpoint must not be able to tell, from the HTTP response
// alone, whether a given email has an account.
func TestForgotPasswordHandler_UnregisteredAndRegisteredEmailsRespondIdentically(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{
		"owner@example.com": {ID: uuid.New(), Email: "owner@example.com"},
	}}
	s := newTestService(q, &fakeTokenStore{})
	h := NewUserAuthHandler(s, false)

	unregisteredReq := httptest.NewRequest(http.MethodPost, "/forgot-password", forgotPasswordBody("nobody@example.com"))
	unregisteredReq.RemoteAddr = "10.0.0.1:1111"
	unregisteredRec := httptest.NewRecorder()
	h.ForgotPassword(unregisteredRec, unregisteredReq)

	registeredReq := httptest.NewRequest(http.MethodPost, "/forgot-password", forgotPasswordBody("owner@example.com"))
	registeredReq.RemoteAddr = "10.0.0.2:2222"
	registeredRec := httptest.NewRecorder()
	h.ForgotPassword(registeredRec, registeredReq)

	if unregisteredRec.Code != http.StatusAccepted {
		t.Fatalf("unregistered email: expected 202, got %d: %s", unregisteredRec.Code, unregisteredRec.Body.String())
	}
	if registeredRec.Code != http.StatusAccepted {
		t.Fatalf("registered email: expected 202, got %d: %s", registeredRec.Code, registeredRec.Body.String())
	}
	if unregisteredRec.Body.Len() != 0 {
		t.Fatalf("unregistered email: expected empty body, got %q", unregisteredRec.Body.String())
	}
	if registeredRec.Body.Len() != 0 {
		t.Fatalf("registered email: expected empty body, got %q", registeredRec.Body.String())
	}
}

func TestForgotPasswordHandler_RateLimitTripsAfterFiveAttempts(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}}
	s := newTestService(q, &fakeTokenStore{})
	h := NewUserAuthHandler(s, false)

	const sameRemoteAddr = "203.0.113.9:4444"
	var lastRec *httptest.ResponseRecorder
	for i := 0; i < 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/forgot-password", forgotPasswordBody("nobody@example.com"))
		req.RemoteAddr = sameRemoteAddr
		rec := httptest.NewRecorder()
		h.ForgotPassword(rec, req)
		lastRec = rec
	}

	if lastRec.Code != http.StatusTooManyRequests {
		t.Fatalf("6th attempt from the same IP: expected 429, got %d: %s", lastRec.Code, lastRec.Body.String())
	}
	if got, want := bodyError(t, lastRec), myerrors.ErrPasswordResetRateLimitExceeded.Error(); got != want {
		t.Fatalf("expected password-reset-specific rate limit message %q, got %q", want, got)
	}
}
