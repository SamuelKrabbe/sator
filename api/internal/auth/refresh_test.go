package auth

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/jackc/pgx/v5"
)

type fakeTokenRow struct {
	hash        string
	subjectID   string
	subjectType string
	expiresAt   time.Time
}

// In-memory stand-in for the sqlc-backed store, so rotation is testable without a DB.
type fakeStore struct {
	rows           map[string]fakeTokenRow
	lookupErr      error
	resolveErr     error
	deleteCalls    []string
	deleteBySubj   []string
	createSubjects []string
}

func newFakeStore() *fakeStore {
	return &fakeStore{rows: make(map[string]fakeTokenRow)}
}

func (f *fakeStore) CreateRefreshToken(_ context.Context, subjectID, subjectType, tokenHash string, expiresAt time.Time) error {
	f.rows[tokenHash] = fakeTokenRow{hash: tokenHash, subjectID: subjectID, subjectType: subjectType, expiresAt: expiresAt}
	f.createSubjects = append(f.createSubjects, subjectID)
	return nil
}

func (f *fakeStore) GetRefreshTokenByHash(_ context.Context, tokenHash string) (RefreshTokenRecord, error) {
	if f.lookupErr != nil {
		return RefreshTokenRecord{}, f.lookupErr
	}
	row, ok := f.rows[tokenHash]
	if !ok {
		return RefreshTokenRecord{}, pgx.ErrNoRows
	}
	return RefreshTokenRecord{SubjectID: row.subjectID, SubjectType: row.subjectType, ExpiresAt: row.expiresAt}, nil
}

func (f *fakeStore) DeleteRefreshTokenByHash(_ context.Context, tokenHash string) error {
	f.deleteCalls = append(f.deleteCalls, tokenHash)
	delete(f.rows, tokenHash)
	return nil
}

func (f *fakeStore) DeleteRefreshTokensBySubject(_ context.Context, subjectID, subjectType string) error {
	f.deleteBySubj = append(f.deleteBySubj, subjectID+"/"+subjectType)
	for h, row := range f.rows {
		if row.subjectID == subjectID && row.subjectType == subjectType {
			delete(f.rows, h)
		}
	}
	return nil
}

func (f *fakeStore) ResolveSubject(_ context.Context, subjectID, subjectType string) (Subject, error) {
	if f.resolveErr != nil {
		return Subject{}, f.resolveErr
	}
	return Subject{ID: subjectID, Type: subjectType}, nil
}

func newRefreshTestService(store *fakeStore) *AuthService {
	return NewAuthService(store, store, &config.Config{
		JWTSecret:              "unit-test-secret-value-not-real",
		JWTExpiration:          time.Hour,
		RefreshTokenExpiration: time.Hour,
	})
}

func TestGenerateRefreshToken_StoresHashNotRawToken(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)

	raw, err := s.GenerateRefreshToken(context.Background(), "u1", "user")
	if err != nil {
		t.Fatalf("GenerateRefreshToken: %v", err)
	}
	if len(store.rows) != 1 {
		t.Fatalf("expected 1 stored row, got %d", len(store.rows))
	}
	for hash := range store.rows {
		if hash == raw {
			t.Fatal("store received the raw token instead of its hash")
		}
	}
}

func TestRefreshAccessToken_RotatesAndDeletesOldHash(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)

	raw, err := s.GenerateRefreshToken(context.Background(), "u1", "user")
	if err != nil {
		t.Fatalf("GenerateRefreshToken: %v", err)
	}

	newAccess, newRefresh, err := s.RefreshAccessToken(context.Background(), raw, "")
	if err != nil {
		t.Fatalf("RefreshAccessToken: %v", err)
	}
	if newAccess == "" || newRefresh == "" {
		t.Fatal("expected non-empty access and refresh tokens")
	}
	if newRefresh == raw {
		t.Fatal("expected a freshly rotated refresh token, got the same one back")
	}

	// The old token must no longer work (deleted, not just superseded).
	if _, _, err := s.RefreshAccessToken(context.Background(), raw, ""); err != myerrors.ErrInvalidRefreshToken {
		t.Fatalf("expected ErrInvalidRefreshToken reusing a rotated token, got %v", err)
	}

	if _, _, err := s.RefreshAccessToken(context.Background(), newRefresh, ""); err != nil {
		t.Fatalf("expected the newly rotated token to work, got %v", err)
	}
}

func TestRefreshAccessToken_UnknownHash(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)

	if _, _, err := s.RefreshAccessToken(context.Background(), "never-issued", ""); err != myerrors.ErrInvalidRefreshToken {
		t.Fatalf("expected ErrInvalidRefreshToken, got %v", err)
	}
}

func TestRefreshAccessToken_ResolverErrorPropagates(t *testing.T) {
	store := newFakeStore()
	store.resolveErr = errors.New("subject type mismatch")
	s := newRefreshTestService(store)

	raw, err := s.GenerateRefreshToken(context.Background(), "u1", "user")
	if err != nil {
		t.Fatalf("GenerateRefreshToken: %v", err)
	}

	if _, _, err := s.RefreshAccessToken(context.Background(), raw, ""); !errors.Is(err, store.resolveErr) || errors.Is(err, myerrors.ErrInvalidRefreshToken) {
		t.Fatalf("expected resolver error to propagate, got %v", err)
	}

	// A failed resolve is a blip, not a verdict: the client keeps the token it holds and retries.
	store.resolveErr = nil
	if _, _, err := s.RefreshAccessToken(context.Background(), raw, ""); err != nil {
		t.Fatalf("the old token must survive a resolver failure, got %v", err)
	}
}

// The app signs out on a refresh 401, so a database blip must not read as one.
func TestRefreshAccessToken_ALookupFailureIsNotAnInvalidToken(t *testing.T) {
	store := newFakeStore()
	store.lookupErr = errors.New("connection refused")
	s := newRefreshTestService(store)

	_, _, err := s.RefreshAccessToken(context.Background(), "any-token", "")
	if errors.Is(err, myerrors.ErrInvalidRefreshToken) || !errors.Is(err, store.lookupErr) {
		t.Fatalf("expected the lookup failure itself, got %v", err)
	}
}

func TestRefreshAccessToken_AVanishedSubjectIsAnInvalidToken(t *testing.T) {
	for _, resolveErr := range []error{pgx.ErrNoRows, myerrors.ErrSubjectTypeMismatch} {
		store := newFakeStore()
		store.resolveErr = resolveErr
		s := newRefreshTestService(store)

		raw, err := s.GenerateRefreshToken(context.Background(), "u1", "user")
		if err != nil {
			t.Fatalf("GenerateRefreshToken: %v", err)
		}
		if _, _, err := s.RefreshAccessToken(context.Background(), raw, ""); err != myerrors.ErrInvalidRefreshToken {
			t.Fatalf("resolver %v: expected ErrInvalidRefreshToken, got %v", resolveErr, err)
		}
		if len(store.rows) != 0 {
			t.Fatalf("resolver %v: a token for a vanished subject must be deleted, %d rows remain", resolveErr, len(store.rows))
		}
	}
}

func TestRevokeRefreshToken(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)

	raw, _ := s.GenerateRefreshToken(context.Background(), "u1", "user")
	if err := s.RevokeRefreshToken(context.Background(), raw); err != nil {
		t.Fatalf("RevokeRefreshToken: %v", err)
	}
	if len(store.rows) != 0 {
		t.Fatalf("expected token removed, %d rows remain", len(store.rows))
	}
}

func TestRevokeAllRefreshTokensBySubject(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)

	_, _ = s.GenerateRefreshToken(context.Background(), "u1", "user")
	_, _ = s.GenerateRefreshToken(context.Background(), "u1", "user")
	_, _ = s.GenerateRefreshToken(context.Background(), "u2", "user")

	if err := s.RevokeAllRefreshTokensBySubject(context.Background(), "u1", "user"); err != nil {
		t.Fatalf("RevokeAllRefreshTokensBySubject: %v", err)
	}
	for _, row := range store.rows {
		if row.subjectID == "u1" {
			t.Fatal("expected all u1 tokens revoked")
		}
	}
	if len(store.rows) != 1 {
		t.Fatalf("expected u2's token to survive, got %d rows", len(store.rows))
	}
}

// A refresh re-binds the session to the page that asked, or every token after the
// first 15 minutes would fall back to the first-cookie rule.
func TestRefreshAccessToken_CarriesTheAudience(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)
	raw, _ := s.GenerateRefreshToken(context.Background(), "u1", "user")

	access, _, err := s.RefreshAccessToken(context.Background(), raw, "https://www.example.com")
	if err != nil {
		t.Fatalf("RefreshAccessToken: %v", err)
	}
	claims, err := s.ValidateAccessToken(access)
	if err != nil {
		t.Fatalf("ValidateAccessToken: %v", err)
	}
	if len(claims.Audience) != 1 || claims.Audience[0] != "https://www.example.com" {
		t.Fatalf("audience %v", claims.Audience)
	}
}
