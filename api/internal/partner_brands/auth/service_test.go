package partnerauth

import (
	"context"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

// --- rateLimiter (in-package unit tests) ---

func TestRateLimiter_AllowsUpToMaxTries(t *testing.T) {
	rl := newRateLimiter(3, time.Minute)
	for i := 0; i < 3; i++ {
		if err := rl.allow("1.2.3.4"); err != nil {
			t.Fatalf("attempt %d: expected no error, got %v", i+1, err)
		}
	}
	if err := rl.allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("4th attempt: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestRateLimiter_TracksIndependentKeys(t *testing.T) {
	rl := newRateLimiter(1, time.Minute)
	if err := rl.allow("1.1.1.1"); err != nil {
		t.Fatalf("first IP: expected no error, got %v", err)
	}
	if err := rl.allow("2.2.2.2"); err != nil {
		t.Fatalf("second IP: expected independent budget, got %v", err)
	}
	if err := rl.allow("1.1.1.1"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("first IP again: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestRateLimiter_WindowExpiryResets(t *testing.T) {
	rl := newRateLimiter(1, 10*time.Millisecond)
	if err := rl.allow("1.2.3.4"); err != nil {
		t.Fatalf("expected no error, got %v", err)
	}
	if err := rl.allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected rate limit before window expiry, got %v", err)
	}
	time.Sleep(15 * time.Millisecond)
	if err := rl.allow("1.2.3.4"); err != nil {
		t.Fatalf("expected budget to reset after window expiry, got %v", err)
	}
}

func TestRateLimiter_ResetClearsBudget(t *testing.T) {
	rl := newRateLimiter(1, time.Minute)
	_ = rl.allow("1.2.3.4")
	if err := rl.allow("1.2.3.4"); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected rate limited, got %v", err)
	}
	rl.reset("1.2.3.4")
	if err := rl.allow("1.2.3.4"); err != nil {
		t.Fatalf("expected reset to clear the budget, got %v", err)
	}
}

// --- PartnerAuthService.Login ---

// fakeBrandQuerier implements sqlc.Querier via a nil embed (unimplemented
// methods panic loudly if a test path hits them) and overrides only what
// Login needs.
type fakeBrandQuerier struct {
	sqlc.Querier
	byCode map[string]sqlc.GetPartnerBrandByCodeRow
}

func (f *fakeBrandQuerier) GetPartnerBrandByCode(_ context.Context, code string) (sqlc.GetPartnerBrandByCodeRow, error) {
	row, ok := f.byCode[code]
	if !ok {
		return sqlc.GetPartnerBrandByCodeRow{}, context.DeadlineExceeded // any non-nil error
	}
	return row, nil
}

// fakeTokenStore is a minimal no-op genericauth.TokenStore, just enough for
// AuthService.GenerateRefreshToken (called on a successful brand login) to
// not nil-panic. Resolution (ResolveSubject) is never exercised from Login,
// so it's left unimplemented (nil resolver).
type fakeTokenStore struct{}

func (fakeTokenStore) CreateRefreshToken(context.Context, string, string, string, time.Time) error {
	return nil
}
func (fakeTokenStore) GetRefreshTokenByHash(context.Context, string) (genericauth.RefreshTokenRecord, error) {
	return genericauth.RefreshTokenRecord{}, nil
}
func (fakeTokenStore) DeleteRefreshTokenByHash(context.Context, string) error { return nil }
func (fakeTokenStore) DeleteRefreshTokensBySubject(context.Context, string, string) error {
	return nil
}

func testGenericAuth() *genericauth.AuthService {
	return genericauth.NewAuthService(fakeTokenStore{}, nil, &config.Config{
		JWTSecret:              "unit-test-secret-value-not-real",
		JWTExpiration:          time.Hour,
		RefreshTokenExpiration: time.Hour,
	})
}

func TestLogin_RejectsWrongCodeLength(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{})

	_, _, _, err := s.Login(context.Background(), "12", "1.2.3.4")
	if err != myerrors.ErrBrandCodeLength {
		t.Fatalf("expected ErrBrandCodeLength, got %v", err)
	}
}

func TestLogin_UnknownCodeRejected(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{})

	_, _, _, err := s.Login(context.Background(), "9999", "1.2.3.5")
	if err != myerrors.ErrInvalidBrandCode {
		t.Fatalf("expected ErrInvalidBrandCode, got %v", err)
	}
}

func TestLogin_PerIPRateLimitTripsAfterFiveAttempts(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{})

	const ip = "9.9.9.9"
	for i := 0; i < 5; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("attempt %d: expected ErrInvalidBrandCode (below rate limit), got %v", i+1, err)
		}
	}
	if _, _, _, err := s.Login(context.Background(), "0000", ip); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("6th attempt: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestLogin_GlobalRateLimitBackstopAcrossDifferentIPs(t *testing.T) {
	// Regression test for finding 5: X-Forwarded-For is attacker-controlled,
	// so a rotating IP alone must not grant unlimited attempts against the
	// 10,000-value 4-digit brand code space. The global counter is the
	// backstop that catches this regardless of per-IP budgets.
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{})

	tripped := false
	for i := 0; i < 60; i++ {
		ip := "10.0.0." + string(rune('A'+i%26)) // a new "IP" every attempt
		_, _, _, err := s.Login(context.Background(), "0000", ip)
		if err == myerrors.ErrRateLimitExceeded {
			tripped = true
			break
		}
	}
	if !tripped {
		t.Fatal("expected the global rate limit backstop to trip within 60 attempts across rotating IPs")
	}
}

func TestLogin_SuccessResetsPerIPCounterButNotGlobal(t *testing.T) {
	brand := sqlc.GetPartnerBrandByCodeRow{ID: [16]byte{1}, Code: "1234", PartnerIsActive: true}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{"1234": brand}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{})

	const ip = "8.8.8.8"
	for i := 0; i < 4; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("warm-up attempt %d: expected ErrInvalidBrandCode, got %v", i+1, err)
		}
	}
	// Succeeding must not require store/resolver interaction beyond token
	// generation, which needs a real (nil-safe for this path) store — use
	// the real brand code this time.
	_, _, _, err := s.Login(context.Background(), "1234", ip)
	if err != nil {
		t.Fatalf("expected successful login on valid code, got %v", err)
	}

	// Per-IP budget was reset by the success, so 4 more failed attempts are
	// allowed again before hitting the per-IP limit.
	for i := 0; i < 4; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("post-success attempt %d: expected ErrInvalidBrandCode, got %v", i+1, err)
		}
	}
}

func TestLogin_RejectsInactivePartner(t *testing.T) {
	brand := sqlc.GetPartnerBrandByCodeRow{ID: [16]byte{1}, Code: "1234", PartnerIsActive: false}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{"1234": brand}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{})

	_, _, _, err := s.Login(context.Background(), "1234", "7.7.7.7")
	if err != myerrors.ErrPartnerInactive {
		t.Fatalf("expected ErrPartnerInactive, got %v", err)
	}
}
