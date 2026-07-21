package auth

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type fakeTokenRow struct {
	hash        string
	subjectID   string
	subjectType string
	expiresAt   time.Time
}

// fakeStore is a minimal in-memory TokenStore + SubjectResolver, standing
// in for the real sqlc-backed Store (internal/user/auth, internal/
// partner_brands/auth) so refresh rotation logic can be tested without a
// database.
type fakeStore struct {
	rows           map[string]fakeTokenRow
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
	row, ok := f.rows[tokenHash]
	if !ok {
		return RefreshTokenRecord{}, errors.New("not found")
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

	newAccess, newRefresh, err := s.RefreshAccessToken(context.Background(), raw)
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
	if _, _, err := s.RefreshAccessToken(context.Background(), raw); err != myerrors.ErrInvalidRefreshToken {
		t.Fatalf("expected ErrInvalidRefreshToken reusing a rotated token, got %v", err)
	}

	// The new one must.
	if _, _, err := s.RefreshAccessToken(context.Background(), newRefresh); err != nil {
		t.Fatalf("expected the newly rotated token to work, got %v", err)
	}
}

func TestRefreshAccessToken_UnknownHash(t *testing.T) {
	store := newFakeStore()
	s := newRefreshTestService(store)

	if _, _, err := s.RefreshAccessToken(context.Background(), "never-issued"); err != myerrors.ErrInvalidRefreshToken {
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

	if _, _, err := s.RefreshAccessToken(context.Background(), raw); err != store.resolveErr {
		t.Fatalf("expected resolver error to propagate, got %v", err)
	}

	// The old hash is deleted-before-resolve (see refresh.go), so even a
	// resolver failure must not leave the old token usable.
	if len(store.rows) != 0 {
		t.Fatalf("expected old token deleted despite resolver failure, %d rows remain", len(store.rows))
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
