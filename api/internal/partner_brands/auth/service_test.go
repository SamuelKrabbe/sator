package partnerauth

import (
	"context"
	"fmt"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

// (O RateLimiter tem teste unitário próprio em internal/auth/ratelimit_test.go,
// pois agora é compartilhado com o sistema de auth de staff.)

// Embed nil: qualquer método sem stub entra em panic. Só as leituras do Login têm stub.
type fakeBrandQuerier struct {
	sqlc.Querier
	byCode   map[string]sqlc.GetBrandSessionByCodeRow
	unlocked map[uuid.UUID]bool
}

func (f *fakeBrandQuerier) ConsumeTestCodeUnlock(_ context.Context, id uuid.UUID) (uuid.UUID, error) {
	if !f.unlocked[id] {
		return uuid.Nil, pgx.ErrNoRows
	}
	delete(f.unlocked, id)
	return id, nil
}

func (f *fakeBrandQuerier) GetBrandSessionByCode(_ context.Context, code string) (sqlc.GetBrandSessionByCodeRow, error) {
	row, ok := f.byCode[code]
	if !ok {
		return sqlc.GetBrandSessionByCodeRow{}, context.DeadlineExceeded // qualquer erro não nil
	}
	return row, nil
}

// O bastante para GenerateRefreshToken não dar panic de nil; o Login nunca resolve um subject.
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
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	_, _, _, err := s.Login(context.Background(), "12", "1.2.3.4", "test-agent/1.0", "", "")
	if err != myerrors.ErrBrandCodeLength {
		t.Fatalf("expected ErrBrandCodeLength, got %v", err)
	}
}

func TestLogin_UnknownCodeRejected(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	_, _, _, err := s.Login(context.Background(), "9999", "1.2.3.5", "test-agent/1.0", "", "")
	if err != myerrors.ErrInvalidBrandCode {
		t.Fatalf("expected ErrInvalidBrandCode, got %v", err)
	}
}

func TestLogin_PerIPRateLimitTripsAfterFiveAttempts(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	const ip = "9.9.9.9"
	for i := 0; i < 5; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("attempt %d: expected ErrInvalidBrandCode (below rate limit), got %v", i+1, err)
		}
	}
	if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("6th attempt: expected ErrRateLimitExceeded, got %v", err)
	}
}

// F-4: o orçamento do backstop fica bem acima do erro de digitação honesto, então tráfego
// comum não fecha o login de marca para todos.
func TestLogin_OrdinaryFailuresNeverTripTheGlobalBackstop(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	// Ninguém erra mais de duas vezes, e 80 falhas numa janela é um dia cheio.
	for i := 0; i < 40; i++ {
		ip := fmt.Sprintf("10.0.%d.1", i)
		for try := 0; try < 2; try++ {
			if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
				t.Fatalf("ip %s attempt %d: expected ErrInvalidBrandCode, got %v", ip, try+1, err)
			}
		}
	}

	if _, _, _, err := s.Login(context.Background(), "0000", "10.9.9.9", "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
		t.Fatalf("expected a fresh IP to still be served after 80 ordinary failures, got %v", err)
	}
}

// Um atacante que rotaciona endereços para um antes de cada limite por IP, então só
// cobrar cada código errado chega ao backstop.
func TestLogin_GlobalBackstopTripsUnderIPRotation(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	for i := 0; i < 25; i++ {
		ip := fmt.Sprintf("172.16.%d.1", i)
		for try := 0; try < 4; try++ {
			if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
				t.Fatalf("ip %s attempt %d: expected ErrInvalidBrandCode, got %v", ip, try+1, err)
			}
		}
	}

	if _, _, _, err := s.Login(context.Background(), "0000", "172.31.0.1", "test-agent/1.0", "", ""); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected the global backstop to refuse a fresh IP after 100 failed codes, got %v", err)
	}
}

// Um assinante IPv6 recebe um /64 inteiro, então uma chave por endereço não limita nada.
func TestLogin_IPv6AddressesInOneSlash64ShareABudget(t *testing.T) {
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	for i := 1; i <= 5; i++ {
		ip := fmt.Sprintf("2001:db8:1:2::%x", i)
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("attempt %d: expected ErrInvalidBrandCode, got %v", i, err)
		}
	}
	if _, _, _, err := s.Login(context.Background(), "0000", "2001:db8:1:2:ffff::1", "test-agent/1.0", "", ""); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected the /64 to be out of attempts, got %v", err)
	}
	if _, _, _, err := s.Login(context.Background(), "0000", "2001:db8:1:3::1", "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
		t.Fatalf("expected the neighbouring /64 to keep its own budget, got %v", err)
	}
}

func TestLogin_SuccessResetsPerIPCounterButNotGlobal(t *testing.T) {
	brand := sqlc.GetBrandSessionByCodeRow{ID: [16]byte{1}, Code: "1234", PartnerIsActive: true}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{"1234": brand}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	const ip = "8.8.8.8"
	for i := 0; i < 4; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("warm-up attempt %d: expected ErrInvalidBrandCode, got %v", i+1, err)
		}
	}
	// Um sucesso só precisa gerar tokens no store, então use o código real aqui.
	_, _, _, err := s.Login(context.Background(), "1234", ip, "test-agent/1.0", "", "")
	if err != nil {
		t.Fatalf("expected successful login on valid code, got %v", err)
	}

	// O sucesso zerou o orçamento por IP, então mais 4 tentativas falhas
	// são permitidas antes de bater no limite por IP.
	for i := 0; i < 4; i++ {
		if _, _, _, err := s.Login(context.Background(), "0000", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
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
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{
		"1234": {ID: brandID, Code: "1234", PartnerIsActive: true},
	}}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	_, _, _, err := s.Login(context.Background(), "1234", "1.2.3.6", "test-agent/1.0", "America/Sao_Paulo", "")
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
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{}}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	_, _, _, err := s.Login(context.Background(), "9999", "1.2.3.7", "test-agent/1.0", "", "")
	if err == nil {
		t.Fatal("expected an error for an unknown code")
	}
	if len(spy.calls) != 0 {
		t.Errorf("expected no RecordLogin call on a failed login, got %d", len(spy.calls))
	}
}

func TestLogin_RejectsInactivePartner(t *testing.T) {
	brand := sqlc.GetBrandSessionByCodeRow{ID: [16]byte{1}, Code: "1234", PartnerIsActive: false}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{"1234": brand}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	_, _, _, err := s.Login(context.Background(), "1234", "7.7.7.7", "test-agent/1.0", "", "")
	if err != myerrors.ErrPartnerInactive {
		t.Fatalf("expected ErrPartnerInactive, got %v", err)
	}
}

// Bloqueado, um código de teste responde igual a um código inexistente, vendedor inativo ou não.
func TestLogin_LockedTestCodeAnswersLikeAWrongCode(t *testing.T) {
	for _, active := range []bool{true, false} {
		brand := sqlc.GetBrandSessionByCodeRow{ID: uuid.New(), Code: "1234", IsTest: true, PartnerIsActive: active}
		q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{"1234": brand}}
		spy := &spyRecorder{}
		s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

		if _, _, _, err := s.Login(context.Background(), "1234", "9.9.9.9", "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("active=%v: expected ErrInvalidBrandCode, got %v", active, err)
		}
		if len(spy.calls) != 0 {
			t.Fatalf("active=%v: a refused login must record nothing", active)
		}
	}
}

// Um código de teste recusado é cobrado no backstop como qualquer código errado, ou vira palpite grátis.
func TestLogin_LockedTestCodeChargesTheGlobalBackstop(t *testing.T) {
	brand := sqlc.GetBrandSessionByCodeRow{ID: uuid.New(), Code: "1234", IsTest: true, PartnerIsActive: true}
	q := &fakeBrandQuerier{byCode: map[string]sqlc.GetBrandSessionByCodeRow{"1234": brand}}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, nil)

	for i := 0; i < globalFailureBudget; i++ {
		ip := fmt.Sprintf("10.1.%d.%d", i/200, i%200)
		if _, _, _, err := s.Login(context.Background(), "1234", ip, "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
			t.Fatalf("attempt %d: expected ErrInvalidBrandCode, got %v", i+1, err)
		}
	}
	if _, _, _, err := s.Login(context.Background(), "1234", "10.9.9.9", "test-agent/1.0", "", ""); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("expected the backstop to be spent, got %v", err)
	}
}

func TestLogin_UnlockedTestCodeSignsInOnceAndRecordsNothing(t *testing.T) {
	id := uuid.New()
	brand := sqlc.GetBrandSessionByCodeRow{ID: id, Code: "1234", IsTest: true, PartnerIsActive: true}
	q := &fakeBrandQuerier{
		byCode:   map[string]sqlc.GetBrandSessionByCodeRow{"1234": brand},
		unlocked: map[uuid.UUID]bool{id: true},
	}
	spy := &spyRecorder{}
	s := NewPartnerAuthService(testGenericAuth(), q, &config.Config{}, spy)

	if _, _, _, err := s.Login(context.Background(), "1234", "9.9.9.9", "test-agent/1.0", "", ""); err != nil {
		t.Fatalf("expected the unlocked login to succeed, got %v", err)
	}
	if len(spy.calls) != 0 {
		t.Fatalf("a test code's login is staff's own device and must not be recorded, got %d", len(spy.calls))
	}
	if _, _, _, err := s.Login(context.Background(), "1234", "9.9.9.9", "test-agent/1.0", "", ""); err != myerrors.ErrInvalidBrandCode {
		t.Fatalf("a second login on one unlock must be refused, got %v", err)
	}
}
