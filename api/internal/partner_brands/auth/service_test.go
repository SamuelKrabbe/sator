package partnerauth

import (
	"context"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// (RateLimiter itself is unit-tested in internal/auth/ratelimit_test.go,
// since it's now shared with the staff auth system.)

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
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	_, _, _, err := s.Login(context.Background(), "12", "1.2.3.4", "test-agent/1.0", "")
	if err != myerrors.ErrBrandCodeLength {
		t.Fatalf("expected ErrBrandCodeLength, got %v", err)
	}
}

func TestLogin_UnknownCodeRejected(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	_, _, _, err := s.Login(context.Background(), "9999", "1.2.3.5", "test-agent/1.0", "")
	if err != myerrors.ErrInvalidBrandCode {
		t.Fatalf("expected ErrInvalidBrandCode, got %v", err)
	}
}

func TestLogin_PerIPRateLimitTripsAfterFiveAttempts(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	const ip = "9.9.9.9"
	for i := 0; i < 5; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("attempt %d: expected ErrInvalidBrandCode (below rate limit), got %v", i+1, err)
		}
	}
	if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", ""); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("6th attempt: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestLogin_GlobalRateLimitBackstopAcrossDifferentIPs(t *testing.T) {
	// Regression test for finding 5: X-Forwarded-For is attacker-controlled,
	// so a rotating IP alone must not grant unlimited attempts against the
	// 10,000-value 4-digit brand code space. The global counter is the
	// backstop that catches this regardless of per-IP budgets.
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	tripped := false
	for i := 0; i < 60; i++ {
		ip := "10.0.0." + string(rune('A'+i%26)) // a new "IP" every attempt
		_, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "")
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
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	const ip = "8.8.8.8"
	for i := 0; i < 4; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("warm-up attempt %d: expected ErrInvalidBrandCode, got %v", i+1, err)
		}
	}
	// Succeeding must not require store/resolver interaction beyond token
	// generation, which needs a real (nil-safe for this path) store — use
	// the real brand code this time.
	_, _, _, err := s.Login(context.Background(), "1234", ip, "test-agent/1.0", "")
	if err != nil {
		t.Fatalf("expected successful login on valid code, got %v", err)
	}

	// Per-IP budget was reset by the success, so 4 more failed attempts are
	// allowed again before hitting the per-IP limit.
	for i := 0; i < 4; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("post-success attempt %d: expected ErrInvalidBrandCode, got %v", i+1, err)
		}
	}
}

type recordedCall struct {
	subjectID   uuid.UUID
	subjectType string
	ip, ua, tz  string
}

type spyRecorder struct {
	calls []recordedCall
}

func (s *spyRecorder) RecordLogin(_ context.Context, subjectID uuid.UUID, subjectType, ip, ua, tz string) {
	s.calls = append(s.calls, recordedCall{subjectID, subjectType, ip, ua, tz})
}

func TestLogin_RecordsAnalyticsEventOnSuccess(t *testing.T) {
	brandID := uuid.New()
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{
		"1234": {ID: brandID, Code: "1234", PartnerIsActive: true},
	}}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	_, _, _, err := s.Login(context.Background(), "1234", "1.2.3.6", "test-agent/1.0", "America/Sao_Paulo")
	if err != nil {
		t.Fatalf("expected successful login, got %v", err)
	}
	if len(spy.calls) != 1 {
		t.Fatalf("expected exactly 1 RecordLogin call, got %d", len(spy.calls))
	}
	got := spy.calls[0]
	if got.subjectID != brandID || got.subjectType != SubjectType || got.ip != "1.2.3.6" || got.ua != "test-agent/1.0" || got.tz != "America/Sao_Paulo" {
		t.Errorf("unexpected recorded call: %+v", got)
	}
}

func TestLogin_DoesNotRecordOnFailedLogin(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{}}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	_, _, _, err := s.Login(context.Background(), "9999", "1.2.3.7", "test-agent/1.0", "")
	if err == nil {
		t.Fatal("expected an error for an unknown code")
	}
	if len(spy.calls) != 0 {
		t.Errorf("expected no RecordLogin call on a failed login, got %d", len(spy.calls))
	}
}

func TestLogin_RejectsInactivePartner(t *testing.T) {
	brand := sqlc.GetPartnerBrandByCodeRow{ID: [16]byte{1}, Code: "1234", PartnerIsActive: false}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetPartnerBrandByCodeRow{"1234": brand}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	_, _, _, err := s.Login(context.Background(), "1234", "7.7.7.7", "test-agent/1.0", "")
	if err != myerrors.ErrPartnerInactive {
		t.Fatalf("expected ErrPartnerInactive, got %v", err)
	}
}
