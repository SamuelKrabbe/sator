package auth

import (
	"strings"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/golang-jwt/jwt/v5"
)

func testAuthService(jwtExpiration time.Duration) *AuthService {
	cfg := &config.Config{
		JWTSecret:     "unit-test-secret-value-not-real",
		JWTExpiration: jwtExpiration,
	}
	return NewAuthService(nil, nil, cfg)
}

func TestGenerateAndValidateAccessToken_RoundTrip(t *testing.T) {
	s := testAuthService(time.Hour)
	subj := Subject{ID: "11111111-1111-1111-1111-111111111111", Type: "user", IsSuperuser: true}

	tok, err := s.GenerateAccessToken(subj, "")
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}

	claims, err := s.ValidateAccessToken(tok)
	if err != nil {
		t.Fatalf("ValidateAccessToken: %v", err)
	}
	if claims.SubjectID != subj.ID || claims.SubjectType != subj.Type || claims.IsSuperuser != subj.IsSuperuser {
		t.Fatalf("claims mismatch: got %+v, want subject %+v", claims, subj)
	}
}

func TestValidateAccessToken_Expired(t *testing.T) {
	s := testAuthService(-time.Minute) // already expired the moment it's issued
	tok, err := s.GenerateAccessToken(Subject{ID: "u1", Type: "user"}, "")
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}

	if _, err := s.ValidateAccessToken(tok); err != myerrors.ErrInvalidToken {
		t.Fatalf("expected ErrInvalidToken for expired token, got %v", err)
	}
}

func TestValidateAccessToken_WrongSecret(t *testing.T) {
	issuer := testAuthService(time.Hour)
	tok, err := issuer.GenerateAccessToken(Subject{ID: "u1", Type: "user"}, "")
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}

	verifier := testAuthService(time.Hour)
	verifier.cfg.JWTSecret = "a-completely-different-secret-value"

	if _, err := verifier.ValidateAccessToken(tok); err != myerrors.ErrInvalidToken {
		t.Fatalf("expected ErrInvalidToken for wrong secret, got %v", err)
	}
}

func TestValidateAccessToken_TamperedPayload(t *testing.T) {
	s := testAuthService(time.Hour)
	tok, err := s.GenerateAccessToken(Subject{ID: "u1", Type: "user"}, "")
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}

	// Flip mid-payload, not the last character: the final base64url symbol carries only
	// 4 significant bits, so some substitutions decode identically.
	parts := strings.Split(tok, ".")
	if len(parts) != 3 {
		t.Fatalf("expected a 3-part JWT, got %d parts", len(parts))
	}
	payload := []byte(parts[1])
	mid := len(payload) / 2
	if payload[mid] == 'A' {
		payload[mid] = 'B'
	} else {
		payload[mid] = 'A'
	}
	parts[1] = string(payload)
	tampered := strings.Join(parts, ".")
	if tampered == tok {
		t.Fatal("tampering produced an identical token, test is broken")
	}

	if _, err := s.ValidateAccessToken(tampered); err != myerrors.ErrInvalidToken {
		t.Fatalf("expected ErrInvalidToken for tampered token, got %v", err)
	}
}

func TestValidateAccessToken_RejectsNonHMACAlg(t *testing.T) {
	s := testAuthService(time.Hour)

	// The keyfunc must reject a non-HMAC alg before it ever checks a signature.
	claims := Claims{
		SubjectID:        "u1",
		SubjectType:      "user",
		RegisteredClaims: jwt.RegisteredClaims{ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Hour))},
	}
	unsigned := jwt.NewWithClaims(jwt.SigningMethodNone, claims)
	tok, err := unsigned.SignedString(jwt.UnsafeAllowNoneSignatureType)
	if err != nil {
		t.Fatalf("forging none-alg token: %v", err)
	}

	if _, err := s.ValidateAccessToken(tok); err != myerrors.ErrInvalidToken {
		t.Fatalf("expected ErrInvalidToken for non-HMAC alg, got %v", err)
	}
}

func TestAccessTokenExpiration(t *testing.T) {
	s := testAuthService(42 * time.Minute)
	if got := s.AccessTokenExpiration(); got != 42*time.Minute {
		t.Fatalf("AccessTokenExpiration() = %v, want 42m", got)
	}
}

func TestGenerateAccessToken_CarriesTheAudience(t *testing.T) {
	s := testAuthService(time.Hour)
	tok, err := s.GenerateAccessToken(Subject{ID: "u1", Type: "user"}, "https://admin.example.com")
	if err != nil {
		t.Fatalf("GenerateAccessToken: %v", err)
	}
	claims, err := s.ValidateAccessToken(tok)
	if err != nil {
		t.Fatalf("ValidateAccessToken: %v", err)
	}
	if len(claims.Audience) != 1 || claims.Audience[0] != "https://admin.example.com" {
		t.Fatalf("audience %v", claims.Audience)
	}
}
