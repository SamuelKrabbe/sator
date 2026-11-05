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

// bodyError decodifica o envelope {"status":..,"error":".."} que helpers.WriteError escreve.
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

// Com TrustProxyHeaders desligado, X-Forwarded-For deve ser ignorado, senão rotacioná-lo
// zera o orçamento por IP e o espaço de códigos de 4 dígitos cai.
func TestPartnerAuthHandler_Login_IgnoresSpoofedXFFByDefault(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	svc := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)
	h := NewPartnerAuthHandler(svc, false) // trustProxyHeaders = false

	sameRemoteAddr := "203.0.113.7:5555"
	var lastStatus int
	for i := 0; i < 6; i++ {
		req := httptest.NewRequest(http.MethodPost, "/auth/brand/login", loginBody("0000"))
		req.RemoteAddr = sameRemoteAddr
		// Um IP falso diferente a cada requisição: deve ser ignorado.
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
		req.Header.Set("X-Real-IP", "10.0.0."+strconv.Itoa(i)) // um IP novo a cada vez
		rec := httptest.NewRecorder()
		h.Login(rec, req)
		lastStatus = rec.Code
	}

	// IPs distintos nunca disparam o limiter, então a falha esperada é a busca do código.
	if lastStatus == http.StatusTooManyRequests {
		t.Fatalf("expected rotating trusted X-Real-IP values to bypass the per-IP limiter, got 429")
	}
}

// Mesmo atrás do proxy, a entrada mais à esquerda do X-Forwarded-For é alegação do próprio cliente.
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
	// A audience é o que separa esta sessão de uma de staff no mesmo navegador.
	claims, err := testGenericAuth().ValidateAccessToken(access)
	if err != nil {
		t.Fatalf("ValidateAccessToken: %v", err)
	}
	if len(claims.Audience) != 1 || claims.Audience[0] != "https://www.example.com" {
		t.Fatalf("audience %v, want the login's Origin", claims.Audience)
	}
}
