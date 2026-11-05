package userauth

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"golang.org/x/crypto/bcrypt"
)

// Embed nil: qualquer método sem stub dá panic explícito. mu protege setResetCalls porque
// RequestPasswordReset escreve nele de uma goroutine em background.
type fakeUserQuerier struct {
	sqlc.Querier
	byEmail      map[string]sqlc.GetUserByEmailRow
	byResetToken map[uuid.UUID]sqlc.User

	mu            sync.Mutex
	setResetCalls []sqlc.SetUserResetTokenParams
	resetPwCalls  []sqlc.ResetUserPasswordParams
}

func (f *fakeUserQuerier) GetUserByEmail(_ context.Context, email string) (sqlc.GetUserByEmailRow, error) {
	row, ok := f.byEmail[email]
	if !ok {
		return sqlc.GetUserByEmailRow{}, pgx.ErrNoRows
	}
	return row, nil
}

func (f *fakeUserQuerier) SetUserResetToken(_ context.Context, arg sqlc.SetUserResetTokenParams) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.setResetCalls = append(f.setResetCalls, arg)
	return nil
}

func (f *fakeUserQuerier) setResetCallsSnapshot() []sqlc.SetUserResetTokenParams {
	f.mu.Lock()
	defer f.mu.Unlock()
	return append([]sqlc.SetUserResetTokenParams(nil), f.setResetCalls...)
}

func (f *fakeUserQuerier) GetUserByResetToken(_ context.Context, token *uuid.UUID) (sqlc.User, error) {
	row, ok := f.byResetToken[*token]
	if !ok {
		return sqlc.User{}, pgx.ErrNoRows
	}
	return row, nil
}

func (f *fakeUserQuerier) ResetUserPassword(_ context.Context, arg sqlc.ResetUserPasswordParams) (uuid.UUID, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.resetPwCalls = append(f.resetPwCalls, arg)
	return arg.ID, nil
}

// A escrita sai de uma goroutine, então não é observável no instante em que
// RequestPasswordReset retorna.
func waitForSetResetCalls(t *testing.T, q *fakeUserQuerier, n int) []sqlc.SetUserResetTokenParams {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for {
		calls := q.setResetCallsSnapshot()
		if len(calls) >= n {
			return calls
		}
		if time.Now().After(deadline) {
			t.Fatalf("timed out waiting for %d SetUserResetToken call(s), got %d", n, len(calls))
		}
		time.Sleep(time.Millisecond)
	}
}

// fakeTokenStore é um genericauth.TokenStore mínimo que registra se
// RevokeAllRefreshTokensBySubject foi chamado, e para qual subject.
type fakeTokenStore struct {
	revokeCalled       bool
	revokedSubjectID   string
	revokedSubjectType string
	revokeErr          error
}

func (f *fakeTokenStore) CreateRefreshToken(context.Context, string, string, string, time.Time) error {
	return nil
}
func (f *fakeTokenStore) GetRefreshTokenByHash(context.Context, string) (genericauth.RefreshTokenRecord, error) {
	return genericauth.RefreshTokenRecord{}, nil
}
func (f *fakeTokenStore) DeleteRefreshTokenByHash(context.Context, string) error { return nil }
func (f *fakeTokenStore) DeleteRefreshTokensBySubject(_ context.Context, subjectID, subjectType string) error {
	f.revokeCalled = true
	f.revokedSubjectID = subjectID
	f.revokedSubjectType = subjectType
	return f.revokeErr
}

func testConfig() *config.Config {
	return &config.Config{
		JWTSecret:              "unit-test-secret-value-not-real",
		JWTExpiration:          time.Hour,
		RefreshTokenExpiration: time.Hour,
		AllowedInviteOrigins:   []string{"https://admin.example.com"},
	}
}

func newTestService(q *fakeUserQuerier, store *fakeTokenStore) *UserAuthService {
	cfg := testConfig()
	a := genericauth.NewAuthService(store, nil, cfg)
	emailer := user.NewEmailService(cfg) // sem credenciais do Resend -> SendPasswordReset/SendInvite não fazem nada
	return NewUserAuthService(a, q, cfg, emailer)
}

func TestRequestPasswordReset_RateLimitTripsAfterFiveAttempts(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}}
	s := newTestService(q, &fakeTokenStore{})

	const ip = "5.5.5.5"
	for i := 0; i < 5; i++ {
		if err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://admin.example.com", "en", ip); err != nil {
			t.Fatalf("attempt %d: expected nil (unknown email swallowed), got %v", i+1, err)
		}
	}
	if err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://admin.example.com", "en", ip); err != myerrors.ErrPasswordResetRateLimitExceeded {
		t.Fatalf("6th attempt: expected ErrPasswordResetRateLimitExceeded, got %v", err)
	}
}

func TestRequestPasswordReset_UnknownEmailReturnsNilAndDoesNotSetToken(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}}
	s := newTestService(q, &fakeTokenStore{})

	err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://admin.example.com", "en", "1.1.1.1")
	if err != nil {
		t.Fatalf("expected nil for unknown email (no enumeration), got %v", err)
	}
	if calls := q.setResetCallsSnapshot(); len(calls) != 0 {
		t.Fatalf("expected no reset token to be set for an unknown email, got %d calls", len(calls))
	}
}

func TestRequestPasswordReset_InvalidAppURLRejected(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}}
	s := newTestService(q, &fakeTokenStore{})

	err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://not-allowed.example.com", "en", "2.2.2.2")
	if err != myerrors.ErrInviteOriginNotAllowed {
		t.Fatalf("expected ErrInviteOriginNotAllowed, got %v", err)
	}
}

func TestRequestPasswordReset_KnownEmailSetsTokenWithOneHourExpiry(t *testing.T) {
	userID := uuid.New()
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{
		"owner@example.com": {ID: userID, Email: "owner@example.com"},
	}}
	s := newTestService(q, &fakeTokenStore{})

	before := time.Now()
	err := s.RequestPasswordReset(context.Background(), "owner@example.com", "https://admin.example.com", "pt", "3.3.3.3")
	if err != nil {
		t.Fatalf("expected nil, got %v", err)
	}
	// Pega "after" só depois que a goroutine terminou: a expiração é calculada dentro dela,
	// não antes de começar.
	calls := waitForSetResetCalls(t, q, 1)
	after := time.Now()
	if len(calls) != 1 {
		t.Fatalf("expected exactly 1 SetUserResetToken call, got %d", len(calls))
	}
	call := calls[0]
	if call.ID != userID {
		t.Fatalf("expected token set for user %s, got %s", userID, call.ID)
	}
	if call.ResetToken == nil {
		t.Fatal("expected a non-nil reset token")
	}
	wantExpiryFloor := before.Add(time.Hour)
	wantExpiryCeil := after.Add(time.Hour)
	if call.ResetTokenExpiresAt == nil || call.ResetTokenExpiresAt.Before(wantExpiryFloor) || call.ResetTokenExpiresAt.After(wantExpiryCeil) {
		t.Fatalf("expected expiry ~1h from now, got %v", call.ResetTokenExpiresAt)
	}
}

func TestResetPassword_MissingFieldsRejected(t *testing.T) {
	s := newTestService(&fakeUserQuerier{}, &fakeTokenStore{})
	if err := s.ResetPassword(context.Background(), "", "somepassword"); err != myerrors.ErrMissingFields {
		t.Fatalf("expected ErrMissingFields for empty token, got %v", err)
	}
	if err := s.ResetPassword(context.Background(), "sometoken", ""); err != myerrors.ErrMissingFields {
		t.Fatalf("expected ErrMissingFields for empty password, got %v", err)
	}
}

func TestResetPassword_ShortPasswordRejected(t *testing.T) {
	s := newTestService(&fakeUserQuerier{}, &fakeTokenStore{})
	if err := s.ResetPassword(context.Background(), uuid.NewString(), "short"); err != myerrors.ErrPasswordTooShort {
		t.Fatalf("expected ErrPasswordTooShort, got %v", err)
	}
}

func TestResetPassword_MalformedTokenRejected(t *testing.T) {
	s := newTestService(&fakeUserQuerier{}, &fakeTokenStore{})
	if err := s.ResetPassword(context.Background(), "not-a-uuid", "longenoughpassword"); err != myerrors.ErrInvalidTokenFmt {
		t.Fatalf("expected ErrInvalidTokenFmt, got %v", err)
	}
}

func TestResetPassword_UnknownOrExpiredTokenRejected(t *testing.T) {
	q := &fakeUserQuerier{byResetToken: map[uuid.UUID]sqlc.User{}}
	s := newTestService(q, &fakeTokenStore{})

	if err := s.ResetPassword(context.Background(), uuid.NewString(), "longenoughpassword"); err != myerrors.ErrInvalidResetToken {
		t.Fatalf("expected ErrInvalidResetToken, got %v", err)
	}
}

func TestResetPassword_SuccessHashesPasswordAndRevokesAllSessions(t *testing.T) {
	userID := uuid.New()
	token := uuid.New()
	q := &fakeUserQuerier{byResetToken: map[uuid.UUID]sqlc.User{
		token: {ID: userID},
	}}
	store := &fakeTokenStore{}
	s := newTestService(q, store)

	if err := s.ResetPassword(context.Background(), token.String(), "brandNewPassword1"); err != nil {
		t.Fatalf("expected nil, got %v", err)
	}

	if len(q.resetPwCalls) != 1 {
		t.Fatalf("expected exactly 1 ResetUserPassword call, got %d", len(q.resetPwCalls))
	}
	call := q.resetPwCalls[0]
	if call.ID != userID {
		t.Fatalf("expected password reset for user %s, got %s", userID, call.ID)
	}
	if bcrypt.CompareHashAndPassword([]byte(call.PasswordHash), []byte("brandNewPassword1")) != nil {
		t.Fatal("expected stored hash to match the new password")
	}

	if !store.revokeCalled {
		t.Fatal("expected RevokeAllRefreshTokensBySubject to be called after a successful reset")
	}
	if store.revokedSubjectID != userID.String() || store.revokedSubjectType != SubjectType {
		t.Fatalf("expected revoke for (%s, %s), got (%s, %s)", userID, SubjectType, store.revokedSubjectID, store.revokedSubjectType)
	}
}

// Um reset é como o staff tranca fora quem tomou a conta; senha nova com as sessões
// antigas vivas mantém esse atacante dentro.
func TestResetPassword_KeepsTheOldPasswordWhenSessionsCannotBeRevoked(t *testing.T) {
	token := uuid.New()
	q := &fakeUserQuerier{byResetToken: map[uuid.UUID]sqlc.User{token: {ID: uuid.New()}}}
	store := &fakeTokenStore{revokeErr: errors.New("db down")}
	s := newTestService(q, store)

	if err := s.ResetPassword(context.Background(), token.String(), "brandNewPassword1"); err == nil {
		t.Fatal("expected an error when sessions could not be revoked")
	}
	if len(q.resetPwCalls) != 0 {
		t.Fatal("password changed although the old sessions survive; the token is spent and the user cannot retry")
	}
}
