# Password Recovery + Admin Email i18n Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a staff-only password recovery flow (forgot-password → emailed reset link → reset-password) to the Sator API, and wire the admin app's existing (but currently unused) language switcher through to the invite and reset-password emails so they render in the caller's chosen language.

**Architecture:** Two new public endpoints (`POST /auth/forgot-password`, `POST /auth/reset-password`) added to the existing `internal/user/auth` domain, backed by a new `reset_token`/`reset_token_expires_at` column pair on `users` (separate from `invite_token`, same shape/pattern). Rate limiting reuses the shared `internal/auth.RateLimiter`. A new `internal/emailtext` package holds per-language (`pt`/`en`/`es`) copy for the two admin-triggered emails; `internal/user/email.go` is refactored to a single shared HTML-shell helper consuming that copy, and both `SendInvite` and the new `SendPasswordReset` take a `lang` parameter. `admin/`'s frontend already stores the active language in `localStorage`; its API layer starts reading and forwarding it exactly the way it already forwards `appURL`.

**Tech Stack:** Go 1.x (stdlib `net/http`, `pgx/v5`, `sqlc`, `goose` migrations, `bcrypt`, `jwt/v5`), React 19 + TypeScript + Vite + Chakra UI 3 (admin/).

## Global Constraints

- Never hand-edit `api/internal/db/sqlc/*.go` — always add/change queries in `api/internal/db/queries/*.sql` then run `sqlc generate` from `api/`.
- Migrations are sequential, goose-formatted, in `api/internal/db/migrations/`, and are the only DB schema source of truth (see `00004_add_invite_token.sql` for the exact shape to mirror).
- Password reset is staff-only (`internal/user/auth`, table `users`); partner-brand auth (`internal/partner_brands/auth`) is unaffected.
- Reuse `config.AllowedInviteOrigins` for the reset-password link's `appURL` allowlist too — no new config var.
- No new dependencies. Everything here is stdlib + packages already imported elsewhere in the repo (`github.com/google/uuid`, `golang.org/x/crypto/bcrypt`, `github.com/jackc/pgx/v5`).
- `go build ./... && go vet ./... && go test ./... -race` must stay clean after every Go task; `npm run lint && npm run build` must stay clean after every admin/ task (run from each respective directory: `api/`, `admin/`).
- Follow `internal/user/auth`'s existing convention: request validation for token+password style DTOs is manual in the service (see `AcceptUserInvite`), not struct tags — `ResetPasswordRequest` follows suit. `ForgotPasswordRequest` follows `internal/user`'s `UserCreateRequest` convention instead (struct tags + `helpers.ParseJSON`'s auto-validation), since it has an `appURL`/`email` shape like that DTO, not a token+password shape.
- Per user instruction: do not touch `CLAUDE.md`'s testing section (admin/app test suite documentation) as part of this plan — flagged as possibly outdated, deferred to a separate task.

---

### Task 1: Migration + sqlc queries for password reset tokens

**Files:**
- Create: `api/internal/db/migrations/00015_add_reset_token.sql`
- Modify: `api/internal/db/queries/users.sql`
- Generated (do not hand-edit, verify only): `api/internal/db/sqlc/users.sql.go`, `api/internal/db/sqlc/models.go`, `api/internal/db/sqlc/querier.go`

**Interfaces:**
- Produces: `sqlc.Queries.SetUserResetToken(ctx, sqlc.SetUserResetTokenParams{ID uuid.UUID, ResetToken *uuid.UUID, ResetTokenExpiresAt *time.Time}) error`, `sqlc.Queries.GetUserByResetToken(ctx, resetToken *uuid.UUID) (sqlc.User, error)`, `sqlc.Queries.ResetUserPassword(ctx, sqlc.ResetUserPasswordParams{ID uuid.UUID, PasswordHash string}) (uuid.UUID, error)`. `sqlc.User` gains `ResetToken *uuid.UUID` and `ResetTokenExpiresAt *time.Time` fields.

- [ ] **Step 1: Write the migration**

```sql
-- +goose Up
ALTER TABLE users
ADD COLUMN reset_token UUID,
ADD COLUMN reset_token_expires_at TIMESTAMPTZ;

-- +goose Down
ALTER TABLE users
DROP COLUMN IF EXISTS reset_token,
DROP COLUMN IF EXISTS reset_token_expires_at;
```

Save as `api/internal/db/migrations/00015_add_reset_token.sql`.

- [ ] **Step 2: Add the three new queries to `api/internal/db/queries/users.sql`**

Insert `SetUserResetToken` and `GetUserByResetToken` directly after the existing `GetUserByInviteToken` query block (grouping all token-lookup queries together):

```sql
-- name: SetUserResetToken :exec
UPDATE users
SET reset_token = $2, reset_token_expires_at = $3, updated_at = NOW()
WHERE id = $1;

-- name: GetUserByResetToken :one
SELECT * FROM users
WHERE reset_token = $1 AND reset_token_expires_at > NOW();
```

Insert `ResetUserPassword` directly after the existing `AcceptUserInvite` query block (grouping password-mutation queries together):

```sql
-- name: ResetUserPassword :one
UPDATE users
SET
    password_hash           = $2,
    reset_token              = NULL,
    reset_token_expires_at   = NULL,
    invite_token             = NULL,
    invite_token_expires_at  = NULL,
    updated_at               = NOW()
WHERE id = $1
RETURNING id;
```

- [ ] **Step 3: Apply the migration and regenerate sqlc code**

```bash
cd api
./run.sh          # starts Podman postgres + go run, leave running in this terminal
```

In a second terminal:

```bash
cd api
./run.sh migrate
sqlc generate
```

- [ ] **Step 4: Verify the generated code compiles and has the expected shape**

```bash
cd api
go build ./...
grep -n "ResetToken" internal/db/sqlc/models.go
grep -n "func (q \*Queries) SetUserResetToken\|func (q \*Queries) GetUserByResetToken\|func (q \*Queries) ResetUserPassword" internal/db/sqlc/users.sql.go
```

Expected: build succeeds; `models.go` shows `ResetToken *uuid.UUID` and `ResetTokenExpiresAt *time.Time` on the `User` struct; all three new functions are present in `users.sql.go`.

- [ ] **Step 5: Stop the local dev stack**

```bash
./run.sh down
```

(Per project convention — leaving it running squats port 8080 for later work.)

- [ ] **Step 6: Commit**

```bash
git add api/internal/db/migrations/00015_add_reset_token.sql api/internal/db/queries/users.sql api/internal/db/sqlc/
git commit -m "feat(api): add reset_token column pair and sqlc queries for password reset"
```

---

### Task 2: New error type for invalid/expired reset tokens

**Files:**
- Modify: `api/internal/my_errors/errors.go`
- Test: `api/internal/my_errors/errors_test.go`

**Interfaces:**
- Produces: `myerrors.ErrInvalidResetToken` (error), mapped to `http.StatusUnauthorized` via `myerrors.HTTPStatus`.

- [ ] **Step 1: Read the existing table-driven test to match its style**

```bash
sed -n '1,40p' api/internal/my_errors/errors_test.go
```

- [ ] **Step 2: Add a failing test case**

Add a new row to the existing `HTTPStatus` table-driven test (same test function used for `ErrInvalidInviteToken` etc.):

```go
{ErrInvalidResetToken, http.StatusUnauthorized},
```

- [ ] **Step 3: Run it to confirm it fails to compile (the symbol doesn't exist yet)**

```bash
cd api
go test ./internal/my_errors/... 2>&1 | tail -20
```

Expected: `undefined: ErrInvalidResetToken`.

- [ ] **Step 4: Add the error and its HTTP mapping**

In `errors.go`, add to the "Auth & Tokens" var block, directly after `ErrInvalidInviteToken`:

```go
ErrInvalidResetToken   = errors.New("invalid or expired reset token")
```

In `HTTPStatus`'s 401 case (same `case` block as `ErrInvalidInviteToken`), add:

```go
errors.Is(err, ErrInvalidResetToken),
```

- [ ] **Step 5: Run the test again**

```bash
cd api
go test ./internal/my_errors/... -v
```

Expected: PASS, including the new case.

- [ ] **Step 6: Commit**

```bash
git add api/internal/my_errors/
git commit -m "feat(api): add ErrInvalidResetToken"
```

---

### Task 3: `UserAuthService.RequestPasswordReset` and `ResetPassword`

**Files:**
- Modify: `api/internal/user/auth/service.go`
- Create: `api/internal/user/auth/service_test.go`

**Interfaces:**
- Consumes: `genericauth.RateLimiter` (`internal/auth/ratelimit.go`, already has `Allow(key string) error`/`Reset(key string)`), `genericauth.AuthService.RevokeAllRefreshTokensBySubject(ctx, subjectID, subjectType string) error` (`internal/auth/refresh.go:82`, currently unused — this is its first caller), `sqlc.Queries.{GetUserByEmail, SetUserResetToken, GetUserByResetToken, ResetUserPassword}` from Task 1, `myerrors.ErrInvalidResetToken` from Task 2, `myerrors.{ErrMissingFields, ErrPasswordTooShort, ErrInvalidTokenFmt, ErrInviteOriginNotAllowed, ErrPasswordHash}` (existing), `user.EmailService.SendPasswordReset(toEmail, resetToken string, expiryHours int64, appURL, lang string) error` (built in Task 6 — for this task, construct a real `*user.EmailService` with empty Resend credentials so it safely no-ops without a network call, exactly like `SendInvite` already does when unconfigured).
- Produces: `func (s *UserAuthService) RequestPasswordReset(ctx context.Context, email, appURL, lang, clientIP string) error`, `func (s *UserAuthService) ResetPassword(ctx context.Context, token, password string) error`. `UserAuthService` struct gains fields `rlReset *genericauth.RateLimiter` and `emailer *user.EmailService`. `NewUserAuthService` signature changes to `NewUserAuthService(a *genericauth.AuthService, q sqlc.Querier, cfg *config.Config, emailer *user.EmailService) *UserAuthService` — **this is a breaking signature change consumed by Task 5 (routes.go)**.

- [ ] **Step 1: Write the failing tests**

Create `api/internal/user/auth/service_test.go`:

```go
package userauth

import (
	"context"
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

// fakeUserQuerier implements sqlc.Querier via a nil embed (unimplemented
// methods panic loudly if a test path hits them) and overrides only what
// RequestPasswordReset/ResetPassword need — same pattern as
// internal/partner_brands/auth/service_test.go's fakeBrandQuerier.
type fakeUserQuerier struct {
	sqlc.Querier
	byEmail      map[string]sqlc.GetUserByEmailRow
	byResetToken map[uuid.UUID]sqlc.User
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
	f.setResetCalls = append(f.setResetCalls, arg)
	return nil
}

func (f *fakeUserQuerier) GetUserByResetToken(_ context.Context, token *uuid.UUID) (sqlc.User, error) {
	row, ok := f.byResetToken[*token]
	if !ok {
		return sqlc.User{}, pgx.ErrNoRows
	}
	return row, nil
}

func (f *fakeUserQuerier) ResetUserPassword(_ context.Context, arg sqlc.ResetUserPasswordParams) (uuid.UUID, error) {
	f.resetPwCalls = append(f.resetPwCalls, arg)
	return arg.ID, nil
}

// fakeTokenStore is a minimal genericauth.TokenStore that records whether
// RevokeAllRefreshTokensBySubject was called, and for which subject.
type fakeTokenStore struct {
	revokeCalled       bool
	revokedSubjectID   string
	revokedSubjectType string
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
	return nil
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
	emailer := user.NewEmailService(cfg) // no Resend creds configured -> SendPasswordReset/SendInvite no-op
	return NewUserAuthService(a, q, cfg, emailer)
}

// --- RequestPasswordReset ---

func TestRequestPasswordReset_RateLimitTripsAfterFiveAttempts(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}}
	s := newTestService(q, &fakeTokenStore{})

	const ip = "5.5.5.5"
	for i := 0; i < 5; i++ {
		if err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://admin.example.com", "en", ip); err != nil {
			t.Fatalf("attempt %d: expected nil (unknown email swallowed), got %v", i+1, err)
		}
	}
	if err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://admin.example.com", "en", ip); err != myerrors.ErrRateLimitExceeded {
		t.Fatalf("6th attempt: expected ErrRateLimitExceeded, got %v", err)
	}
}

func TestRequestPasswordReset_UnknownEmailReturnsNilAndDoesNotSetToken(t *testing.T) {
	q := &fakeUserQuerier{byEmail: map[string]sqlc.GetUserByEmailRow{}}
	s := newTestService(q, &fakeTokenStore{})

	err := s.RequestPasswordReset(context.Background(), "nobody@example.com", "https://admin.example.com", "en", "1.1.1.1")
	if err != nil {
		t.Fatalf("expected nil for unknown email (no enumeration), got %v", err)
	}
	if len(q.setResetCalls) != 0 {
		t.Fatalf("expected no reset token to be set for an unknown email, got %d calls", len(q.setResetCalls))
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
	after := time.Now()
	if err != nil {
		t.Fatalf("expected nil, got %v", err)
	}
	if len(q.setResetCalls) != 1 {
		t.Fatalf("expected exactly 1 SetUserResetToken call, got %d", len(q.setResetCalls))
	}
	call := q.setResetCalls[0]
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

// --- ResetPassword ---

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
```

- [ ] **Step 2: Run tests to verify they fail (compile error — methods/fields don't exist yet)**

```bash
cd api
go test ./internal/user/auth/... 2>&1 | tail -30
```

Expected: compile failure referencing `RequestPasswordReset`, `ResetPassword`, `rlReset`, `emailer` undefined, and `NewUserAuthService` wrong argument count.

- [ ] **Step 3: Implement**

In `internal/user/auth/service.go`:

1. Add the import `"github.com/SamuelKrabbe/calculadora-spv/back/internal/user"` (package name `user`; no collision with this file's own `userauth` package name).
2. Rename `minAcceptInvitePasswordLength` to `minPasswordLength` (it's about to be shared by two flows, not just accept-invite) and update its one existing usage in `AcceptUserInvite`.
3. Update the struct and constructor:

```go
type UserAuthService struct {
	a       *genericauth.AuthService
	q       sqlc.Querier
	cfg     *config.Config
	rl      *genericauth.RateLimiter
	rlReset *genericauth.RateLimiter
	emailer *user.EmailService
}

func NewUserAuthService(a *genericauth.AuthService, q sqlc.Querier, cfg *config.Config, emailer *user.EmailService) *UserAuthService {
	return &UserAuthService{
		a:       a,
		q:       q,
		cfg:     cfg,
		rl:      genericauth.NewRateLimiter(5, 15*time.Minute), // 5 attempts per 15 minutes, per IP
		rlReset: genericauth.NewRateLimiter(5, 15*time.Minute), // separate budget: distinct abuse surface from login
		emailer: emailer,
	}
}
```

4. Add the app-URL allowlist helper (mirrors `internal/user/service.go`'s `resolveInviteAppURL` — kept as a separate small function here rather than exported/shared across packages, since it's a 5-line loop over `cfg.AllowedInviteOrigins`):

```go
func (s *UserAuthService) resolveAppURL(appURL string) (string, error) {
	for _, allowed := range s.cfg.AllowedInviteOrigins {
		if allowed == appURL {
			return appURL, nil
		}
	}
	return "", myerrors.ErrInviteOriginNotAllowed
}
```

5. Add the two new methods (place after `AcceptUserInvite`):

```go
func (s *UserAuthService) RequestPasswordReset(
	ctx context.Context,
	email, appURL, lang, clientIP string,
) error {
	if err := s.rlReset.Allow(clientIP); err != nil {
		return err
	}

	resolvedAppURL, err := s.resolveAppURL(appURL)
	if err != nil {
		return err
	}

	dbUser, err := s.q.GetUserByEmail(ctx, email)
	if err != nil {
		// Unknown email: return nil, not an error — the handler always
		// responds 202 either way, so a differing error path here would
		// leak whether the address has an account.
		return nil
	}

	resetToken := uuid.New()
	expiry := time.Now().Add(time.Hour)

	if err := s.q.SetUserResetToken(ctx, sqlc.SetUserResetTokenParams{
		ID:                  dbUser.ID,
		ResetToken:          &resetToken,
		ResetTokenExpiresAt: &expiry,
	}); err != nil {
		fmt.Printf("warn: failed to set reset token for %s: %v\n", email, err)
		return nil
	}

	if emailErr := s.emailer.SendPasswordReset(email, resetToken.String(), 1, resolvedAppURL, lang); emailErr != nil {
		fmt.Printf("warn: failed to send password reset email to %s: %v\n", email, emailErr)
	}

	return nil
}

func (s *UserAuthService) ResetPassword(ctx context.Context, token, password string) error {
	if token == "" || password == "" {
		return myerrors.ErrMissingFields
	}
	if len(password) < minPasswordLength {
		return myerrors.ErrPasswordTooShort
	}

	resetToken := uuid.UUID{}
	if err := resetToken.Scan(token); err != nil {
		return myerrors.ErrInvalidTokenFmt
	}

	dbUser, err := s.q.GetUserByResetToken(ctx, &resetToken)
	if err != nil {
		return myerrors.ErrInvalidResetToken
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return myerrors.ErrPasswordHash
	}

	if _, err := s.q.ResetUserPassword(ctx, sqlc.ResetUserPasswordParams{
		ID:           dbUser.ID,
		PasswordHash: string(hash),
	}); err != nil {
		return fmt.Errorf("resetting password: %w", err)
	}

	if err := s.a.RevokeAllRefreshTokensBySubject(ctx, dbUser.ID.String(), SubjectType); err != nil {
		fmt.Printf("warn: failed to revoke sessions after password reset for user %s: %v\n", dbUser.ID, err)
	}

	return nil
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd api
go build ./... 2>&1 | tail -30
```

Expected at this point: build fails only in `internal/server/routes.go` (still calling `NewUserAuthService` with the old 3-arg signature) — that's expected and fixed in Task 5. Confirm the *only* failure is that call site:

```bash
go build ./... 2>&1
```

Expected output: exactly one error, `not enough arguments in call to userauth.NewUserAuthService` at `internal/server/routes.go`.

```bash
go test ./internal/user/auth/... -race -v
```

Expected: all tests PASS (this package compiles standalone even though `internal/server` doesn't yet).

- [ ] **Step 5: Commit**

```bash
git add api/internal/user/auth/service.go api/internal/user/auth/service_test.go
git commit -m "feat(api): add RequestPasswordReset and ResetPassword to UserAuthService"
```

---

### Task 4: `internal/emailtext` — per-language email copy

**Files:**
- Create: `api/internal/emailtext/emailtext.go`
- Test: `api/internal/emailtext/emailtext_test.go`

**Interfaces:**
- Produces: `emailtext.InviteText{Subject, Heading, Body, ButtonLabel, Footer string}`, `emailtext.Invite(lang string) InviteText`, `emailtext.PasswordResetText{Subject, Heading, Body, ButtonLabel, Footer string}`, `emailtext.PasswordReset(lang string) PasswordResetText`. Both `Subject` fields are `fmt.Sprintf`-ready with one `%s` verb (app name); both `Body` fields have one `%d` verb (expiry hours).

- [ ] **Step 1: Write the failing test**

Create `api/internal/emailtext/emailtext_test.go`:

```go
package emailtext

import "testing"

func TestInvite_DefaultsToPortugueseOnUnknownLang(t *testing.T) {
	for _, lang := range []string{"", "fr", "xx"} {
		got := Invite(lang)
		want := Invite("pt")
		if got != want {
			t.Fatalf("Invite(%q): expected pt fallback %+v, got %+v", lang, want, got)
		}
	}
}

func TestInvite_AllThreeLanguagesAreDistinctAndNonEmpty(t *testing.T) {
	seen := map[string]bool{}
	for _, lang := range []string{"pt", "en", "es"} {
		text := Invite(lang)
		if text.Subject == "" || text.Heading == "" || text.Body == "" || text.ButtonLabel == "" || text.Footer == "" {
			t.Fatalf("Invite(%q): expected all fields non-empty, got %+v", lang, text)
		}
		if seen[text.Heading] {
			t.Fatalf("Invite(%q): heading %q duplicates another language's heading", lang, text.Heading)
		}
		seen[text.Heading] = true
	}
}

func TestPasswordReset_DefaultsToPortugueseOnUnknownLang(t *testing.T) {
	for _, lang := range []string{"", "fr", "xx"} {
		got := PasswordReset(lang)
		want := PasswordReset("pt")
		if got != want {
			t.Fatalf("PasswordReset(%q): expected pt fallback %+v, got %+v", lang, want, got)
		}
	}
}

func TestPasswordReset_AllThreeLanguagesAreDistinctAndNonEmpty(t *testing.T) {
	seen := map[string]bool{}
	for _, lang := range []string{"pt", "en", "es"} {
		text := PasswordReset(lang)
		if text.Subject == "" || text.Heading == "" || text.Body == "" || text.ButtonLabel == "" || text.Footer == "" {
			t.Fatalf("PasswordReset(%q): expected all fields non-empty, got %+v", lang, text)
		}
		if seen[text.Heading] {
			t.Fatalf("PasswordReset(%q): heading %q duplicates another language's heading", lang, text.Heading)
		}
		seen[text.Heading] = true
	}
}
```

- [ ] **Step 2: Run to verify it fails**

```bash
cd api
go test ./internal/emailtext/... 2>&1 | tail -20
```

Expected: build failure, package `emailtext` doesn't exist yet.

- [ ] **Step 3: Implement**

Create `api/internal/emailtext/emailtext.go`:

```go
// Package emailtext holds per-language copy for the admin-triggered
// transactional emails (invite, password reset). Mirrors the shape of
// admin/src/i18n's dictionaries[language] lookup: a fixed set of known
// language codes, defaulting to Portuguese on anything else.
package emailtext

type InviteText struct {
	Subject     string // fmt.Sprintf verb: %s app name
	Heading     string
	Body        string // fmt.Sprintf verb: %d expiry hours
	ButtonLabel string
	Footer      string
}

type PasswordResetText struct {
	Subject     string // fmt.Sprintf verb: %s app name
	Heading     string
	Body        string // fmt.Sprintf verb: %d expiry hours
	ButtonLabel string
	Footer      string
}

func Invite(lang string) InviteText {
	switch lang {
	case "en":
		return InviteText{
			Subject:     "You've been invited to %s",
			Heading:     "You've been invited!",
			Body:        "Your account has been created. Click the button below to set your password and access the system. This link expires in %d hours.",
			ButtonLabel: "Accept invite",
			Footer:      "If you weren't expecting this email, you can safely ignore it.",
		}
	case "es":
		return InviteText{
			Subject:     "Has sido invitado a %s",
			Heading:     "¡Has sido invitado!",
			Body:        "Tu cuenta ha sido creada. Haz clic en el botón de abajo para definir tu contraseña y acceder al sistema. Este enlace expira en %d horas.",
			ButtonLabel: "Aceptar invitación",
			Footer:      "Si no esperabas este correo, puedes ignorarlo de forma segura.",
		}
	default: // "pt" and any unrecognized code
		return InviteText{
			Subject:     "Convite para acessar o %s",
			Heading:     "Você foi convidado!",
			Body:        "Sua conta foi criada. Clique no botão abaixo para definir sua senha e acessar o sistema. Este link expira em %d horas.",
			ButtonLabel: "Aceitar convite",
			Footer:      "Se você não esperava este e-mail, pode ignorá-lo com segurança.",
		}
	}
}

func PasswordReset(lang string) PasswordResetText {
	switch lang {
	case "en":
		return PasswordResetText{
			Subject:     "Password reset - %s",
			Heading:     "Reset your password",
			Body:        "We received a request to reset your account password. Click the button below to choose a new one. This link expires in %d hour(s).",
			ButtonLabel: "Reset password",
			Footer:      "If you didn't request this, you can safely ignore this email — your current password will keep working.",
		}
	case "es":
		return PasswordResetText{
			Subject:     "Restablecimiento de contraseña - %s",
			Heading:     "Restablece tu contraseña",
			Body:        "Recibimos una solicitud para restablecer la contraseña de tu cuenta. Haz clic en el botón de abajo para elegir una nueva. Este enlace expira en %d hora(s).",
			ButtonLabel: "Restablecer contraseña",
			Footer:      "Si no solicitaste esto, puedes ignorar este correo de forma segura — tu contraseña actual seguirá funcionando.",
		}
	default: // "pt" and any unrecognized code
		return PasswordResetText{
			Subject:     "Redefinição de senha - %s",
			Heading:     "Redefinir sua senha",
			Body:        "Recebemos uma solicitação para redefinir a senha da sua conta. Clique no botão abaixo para escolher uma nova senha. Este link expira em %d hora(s).",
			ButtonLabel: "Redefinir senha",
			Footer:      "Se você não solicitou isso, pode ignorar este e-mail com segurança — sua senha atual continuará funcionando.",
		}
	}
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd api
go test ./internal/emailtext/... -v
```

Expected: all 4 tests PASS.

- [ ] **Step 5: Commit**

```bash
git add api/internal/emailtext/
git commit -m "feat(api): add emailtext package with pt/en/es invite and reset-password copy"
```

---

### Task 5: Refactor `internal/user/email.go` — shared HTML template, language-aware `SendInvite`, new `SendPasswordReset`

**Files:**
- Modify: `api/internal/user/email.go`

**Interfaces:**
- Consumes: `emailtext.Invite(lang string) emailtext.InviteText`, `emailtext.PasswordReset(lang string) emailtext.PasswordResetText` (Task 4).
- Produces: `func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiryHours int64, appURL, lang string) error` (signature change: new trailing `lang` param — **breaking change consumed by Task 7**), `func (e *EmailService) SendPasswordReset(toEmail, resetToken string, expiryHours int64, appURL, lang string) error` (new — consumed by Task 3, already written against this exact signature).

- [ ] **Step 1: Replace the file contents**

```go
package user

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/emailtext"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
)

type EmailService struct {
	resend   *helpers.ResendSender
	apiKey   string
	fromAddr string
	appName  string
}

func NewEmailService(cfg *config.Config) *EmailService {
	// Dynamic fallback for the App Name
	appName := cfg.AppName
	if appName == "" {
		appName = "Sator"
	}

	return &EmailService{
		resend:   helpers.NewResendSender(cfg.ResendAPIKey, cfg.EmailTimeout),
		apiKey:   cfg.ResendAPIKey,
		fromAddr: cfg.EmailFrom,
		appName:  appName,
	}
}

// renderEmailHTML is the shared shell for every admin-triggered transactional
// email (invite, password reset): a heading, a body paragraph, a single CTA
// button, and a small-print footer. Extracted so the two flows don't each
// hand-duplicate the same markup across three languages.
func renderEmailHTML(heading, body, buttonLabel, buttonURL, footer string) string {
	return fmt.Sprintf(`
	<!DOCTYPE html>
	<html>
	<body style="font-family: sans-serif; color: #1a1a1a; max-width: 480px; margin: 0 auto; padding: 32px;">
	<h2 style="margin-bottom: 8px;">%s</h2>
	<p style="color: #555; margin-bottom: 24px;">%s</p>
	<a href="%s"
	style="display: inline-block; background: #3d7a4f; color: white; text-decoration: none;
	padding: 12px 24px; border-radius: 8px; font-weight: 600;">
	%s
	</a>
	<p style="color: #aaa; font-size: 12px; margin-top: 32px;">%s</p>
	</body>
	</html>`, heading, body, buttonURL, buttonLabel, footer)
}

func (e *EmailService) SendInvite(toEmail, inviteToken string, inviteExpiryHours int64, appURL, lang string) error {
	// Without a Resend API key/from-address there's nothing to send with —
	// every invite would otherwise fail at the API call, e.g. in any local
	// or test environment that doesn't set these.
	if e.apiKey == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping invite email to %s: RESEND_API_KEY/EMAIL_FROM not configured\n", toEmail)
		return nil
	}

	text := emailtext.Invite(lang)
	inviteURL := fmt.Sprintf("%s/accept-invite?token=%s", appURL, inviteToken)
	body := fmt.Sprintf(text.Body, inviteExpiryHours)
	subject := fmt.Sprintf(text.Subject, e.appName)
	html := renderEmailHTML(text.Heading, body, text.ButtonLabel, inviteURL, text.Footer)

	if err := e.resend.SendHTML(context.Background(), e.fromAddr, toEmail, subject, html); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}

func (e *EmailService) SendPasswordReset(toEmail, resetToken string, expiryHours int64, appURL, lang string) error {
	if e.apiKey == "" || e.fromAddr == "" {
		fmt.Printf("warn: skipping password reset email to %s: RESEND_API_KEY/EMAIL_FROM not configured\n", toEmail)
		return nil
	}

	text := emailtext.PasswordReset(lang)
	resetURL := fmt.Sprintf("%s/reset-password?token=%s", appURL, resetToken)
	body := fmt.Sprintf(text.Body, expiryHours)
	subject := fmt.Sprintf(text.Subject, e.appName)
	html := renderEmailHTML(text.Heading, body, text.ButtonLabel, resetURL, text.Footer)

	if err := e.resend.SendHTML(context.Background(), e.fromAddr, toEmail, subject, html); err != nil {
		return fmt.Errorf("sending email: %w", err)
	}

	return nil
}
```

- [ ] **Step 2: Build to confirm the only failures are the now-stale `SendInvite` call sites**

```bash
cd api
go build ./... 2>&1
```

Expected: errors only in `internal/user/service.go` (`SendInvite` called with 4 args, now needs 5) and possibly `internal/user/auth/service.go` if Task 3 was done first (it already calls the 5-arg `SendPasswordReset`, so it should be fine). Task 6 fixes the `internal/user/service.go` call site.

- [ ] **Step 3: Commit**

```bash
git add api/internal/user/email.go
git commit -m "feat(api): refactor email templates to shared HTML shell, add lang param and SendPasswordReset"
```

(Committing here even though the build is red is intentional — the next task's diff is what fixes the caller. If your workflow requires green-at-every-commit, squash Tasks 5+6 into one commit instead.)

---

### Task 6: Thread `lang` through the invite flow (`internal/user`)

**Files:**
- Modify: `api/internal/user/dto.go`
- Modify: `api/internal/user/service.go`
- Modify: `api/internal/user/handler.go`

**Interfaces:**
- Consumes: `EmailService.SendInvite(toEmail, inviteToken string, inviteExpiryHours int64, appURL, lang string) error` (Task 5).
- Produces: `UserCreateRequest.Lang string` (new field, `json:"lang"`, no validate tag — optional, defaults to `"pt"` inside `emailtext.Invite` when empty), `UserService.CreateInvitedUser(ctx, actorID uuid.UUID, email, appURL, lang string) (UserModel, bool, error)` (signature change — new trailing `lang` param).

- [ ] **Step 1: Add `Lang` to the request DTO**

In `api/internal/user/dto.go`, add to `UserCreateRequest`:

```go
type UserCreateRequest struct {
	Email string `json:"email"`
	// AppURL is the caller's own origin (e.g. https://admin.example.com.br),
	// used to build the invite link instead of a hardcoded server-side URL.
	// Must match an entry in config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Lang is the admin caller's active UI language (pt/en/es), used to pick
	// the invite email's copy. Optional — emailtext.Invite defaults to "pt"
	// on empty/unrecognized values.
	Lang string `json:"lang"`
}
```

- [ ] **Step 2: Thread `lang` through the service**

In `api/internal/user/service.go`:

1. Change `CreateInvitedUser`'s signature to accept `lang string` as a new trailing parameter, and pass it through to `finishInviteFlow`:

```go
func (s *UserService) CreateInvitedUser(
	ctx context.Context,
	actorID uuid.UUID,
	email string,
	appURL string,
	lang string,
) (UserModel, bool, error) {
```

(only the signature line and the `finishInviteFlow` call at the bottom change — the call becomes:)

```go
	return s.finishInviteFlow(tx, qtx, ctx, actorID, dbUser, email, inviteToken, inviteExpiry, resolvedAppURL, lang)
```

2. Change `finishInviteFlow`'s signature to accept `lang string` and pass it to `SendInvite`:

```go
func (s *UserService) finishInviteFlow(
	tx pgx.Tx,
	qtx *sqlc.Queries,
	ctx context.Context,
	actorID uuid.UUID,
	dbUser sqlc.User,
	email string,
	inviteToken uuid.UUID,
	inviteExpiry time.Time,
	appURL string,
	lang string,
) (UserModel, bool, error) {
```

and update the `SendInvite` call:

```go
	if emailErr := s.m.SendInvite(email, tokenStr, inviteExpiryInHours, appURL, lang); emailErr != nil {
```

- [ ] **Step 3: Pass `req.Lang` from the handler**

In `api/internal/user/handler.go`, `CreateUser`:

```go
	user, emailSent, err := h.s.CreateInvitedUser(r.Context(), actorID, req.Email, req.AppURL, req.Lang)
```

- [ ] **Step 4: Build and run the full backend test suite**

```bash
cd api
go build ./...
go vet ./...
go test ./... -race
```

Expected: clean build, clean vet, all tests pass (including Tasks 3 and 4's new tests, and the pre-existing suite).

- [ ] **Step 5: Commit**

```bash
git add api/internal/user/dto.go api/internal/user/service.go api/internal/user/handler.go
git commit -m "feat(api): thread lang through the invite-user flow"
```

---

### Task 7: Wire the new routes and constructor dependency (`internal/server/routes.go`)

**Files:**
- Modify: `api/internal/server/routes.go`

**Interfaces:**
- Consumes: `userauth.NewUserAuthService(a, q, cfg, emailer)` (Task 3's new signature), `userAuthHandler.ForgotPassword`/`userAuthHandler.ResetPassword` (Task 8 — written next, but wired here; if executing tasks in order, come back to re-run `go build` after Task 8 lands).

- [ ] **Step 1: Reorder service construction so `emailService` exists before `userAuthService`**

In `MapHandlers`, move the `emailService := user.NewEmailService(s.cfg)` line so it's declared before `userAuthService`, and pass it in:

```go
	// Core Generic Token Services
	userGenericAuth := userauth.NewAuthService(s.queries, s.cfg)
	partnerGenericAuth := partnerauth.NewAuthService(s.queries, s.cfg)

	// High-Level Domain Services
	emailService := user.NewEmailService(s.cfg)
	userAuthService := userauth.NewUserAuthService(userGenericAuth, s.queries, s.cfg, emailService)
	partnerAuthService := partnerauth.NewPartnerAuthService(partnerGenericAuth, s.queries, s.cfg)
	systemService := system.NewSystemService(s.queries, userAuthService, s.cfg)
	eventService := sse.NewEventService(s.queries, s.sseCtx)
	feedbackEmailService := feedback.NewEmailService(s.cfg)
```

(Remove the old standalone `emailService := user.NewEmailService(s.cfg)` line that used to sit further down, right before `userService := user.NewUserService(...)` — `userService`'s construction is unaffected, it still takes `emailService` as before, just now referencing the one declared earlier.)

- [ ] **Step 2: Add the two public routes**

In the `PUBLIC ROUTES` section, directly after the existing `POST /auth/accept-invite` line:

```go
	s.router.HandleFunc("POST "+api+"/auth/login", userAuthHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/brand/login", partnerAuthHandler.Login)
	s.router.HandleFunc("POST "+api+"/auth/accept-invite", userAuthHandler.AcceptUserInvite)
	s.router.HandleFunc("POST "+api+"/auth/forgot-password", userAuthHandler.ForgotPassword)
	s.router.HandleFunc("POST "+api+"/auth/reset-password", userAuthHandler.ResetPassword)
```

- [ ] **Step 3: Build**

```bash
cd api
go build ./... 2>&1
```

Expected: fails only on `userAuthHandler.ForgotPassword`/`userAuthHandler.ResetPassword` not existing yet — that's Task 8. Do Task 8, then return here and re-run:

```bash
go build ./... && go vet ./... && go test ./... -race
```

Expected: clean.

- [ ] **Step 4: Commit**

```bash
git add api/internal/server/routes.go
git commit -m "feat(api): wire forgot-password/reset-password routes and inject emailer into UserAuthService"
```

---

### Task 8: `ForgotPassword`/`ResetPassword` DTOs and handlers

**Files:**
- Modify: `api/internal/user/auth/dto.go`
- Modify: `api/internal/user/auth/handler.go`

**Interfaces:**
- Consumes: `UserAuthService.RequestPasswordReset(ctx, email, appURL, lang, clientIP string) error`, `UserAuthService.ResetPassword(ctx, token, password string) error` (Task 3).
- Produces: `ForgotPasswordRequest{Email, AppURL, Lang string}`, `ResetPasswordRequest{Token, Password string}`, `UserAuthHandler.ForgotPassword`, `UserAuthHandler.ResetPassword` (both `http.HandlerFunc`-shaped methods, consumed by Task 7's routes.go).

- [ ] **Step 1: Add the DTOs**

In `api/internal/user/auth/dto.go`, add:

```go
type ForgotPasswordRequest struct {
	Email string `json:"email" validate:"required,email"`
	// AppURL is the caller's own origin, used to build the reset link.
	// Must match an entry in config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Lang is the admin caller's active UI language (pt/en/es). Optional —
	// defaults to "pt" on empty/unrecognized values.
	Lang string `json:"lang"`
}

type ResetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}
```

- [ ] **Step 2: Add the handlers**

In `api/internal/user/auth/handler.go`, add after `AcceptUserInvite`:

```go
func (h *UserAuthHandler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req ForgotPasswordRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	clientIP, _, _ := net.SplitHostPort(r.RemoteAddr)
	if h.trustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			clientIP = strings.TrimSpace(strings.Split(xff, ",")[0])
		}
	}

	// Always responds 202 regardless of whether the email matched an
	// account — RequestPasswordReset itself returns nil for an unknown
	// email specifically so this handler can't tell the two cases apart.
	// Rate-limit and appURL-allowlist failures are real caller-facing
	// errors, not enumeration risks, so those still surface normally.
	if err := h.s.RequestPasswordReset(r.Context(), req.Email, req.AppURL, req.Lang, clientIP); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusAccepted)
}

func (h *UserAuthHandler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req ResetPasswordRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	if err := h.s.ResetPassword(r.Context(), req.Token, req.Password); err != nil {
		status := myerrors.HTTPStatus(err)
		if status == http.StatusInternalServerError {
			helpers.WriteError(w, status, errors.New("internal server error"))
			return
		}
		helpers.WriteError(w, status, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
```

- [ ] **Step 3: Full backend build/vet/test**

```bash
cd api
go build ./...
go vet ./...
go test ./... -race
```

Expected: clean (this also finally makes Task 7's `routes.go` compile — re-verify it here too).

- [ ] **Step 4: Manual smoke test against a running instance**

```bash
cd api
./run.sh
```

In a second terminal (adjust `AllowedInviteOrigins`/`.env` if needed so `http://localhost:5173` — or whatever admin/'s dev origin is — is allowlisted):

```bash
curl -i -X POST http://localhost:8080/api/v1/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"nonexistent@example.com","appURL":"http://localhost:5173","lang":"en"}'
```

Expected: `202 Accepted`, empty body, regardless of the email existing.

```bash
curl -i -X POST http://localhost:8080/api/v1/auth/reset-password \
  -H "Content-Type: application/json" \
  -d '{"token":"not-a-real-token","password":"somepassword123"}'
```

Expected: `401 Unauthorized` with `{"error":"invalid or expired reset token"}`.

Then stop the stack:

```bash
./run.sh down
```

- [ ] **Step 5: Commit**

```bash
git add api/internal/user/auth/dto.go api/internal/user/auth/handler.go
git commit -m "feat(api): add ForgotPassword/ResetPassword handlers"
```

---

### Task 9: admin/ — read `lang` from localStorage and forward it on invite + new password-reset API calls

**Files:**
- Modify: `admin/src/features/users/api/users.ts`
- Modify: `admin/src/features/auth/api/auth.ts`

**Interfaces:**
- Consumes: `LANGUAGE_STORAGE_KEY` and `Language` type (`admin/src/i18n/LanguageContext.ts`, already exported via `@/i18n`).
- Produces: `admin/src/features/auth/api/auth.ts` gains `forgotPassword(payload: {email: string; appURL: string}): Promise<void>` and `resetPassword(payload: {token: string; password: string}): Promise<void>`.

- [ ] **Step 1: Add a small shared "current language" reader**

In `admin/src/features/auth/api/auth.ts`, add near the top (after imports):

```ts
import { LANGUAGE_STORAGE_KEY, type Language } from "@/i18n";

function isLanguage(value: string | null): value is Language {
  return value === "pt" || value === "en" || value === "es";
}

// Mirrors LanguageProvider's getInitialLanguage — read directly from
// localStorage rather than the React context, since these are plain
// fetch functions called outside of any component.
function currentLang(): Language {
  if (typeof window === "undefined") return "pt";
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLanguage(stored) ? stored : "pt";
}
```

- [ ] **Step 2: Send `lang` on invite creation**

In `admin/src/features/users/api/users.ts`, add the same import and update `createUser`:

```ts
import { LANGUAGE_STORAGE_KEY, type Language } from "@/i18n";

function isLanguage(value: string | null): value is Language {
  return value === "pt" || value === "en" || value === "es";
}

function currentLang(): Language {
  if (typeof window === "undefined") return "pt";
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  return isLanguage(stored) ? stored : "pt";
}

export async function createUser(data: CreateUserRequest): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}`, "POST", {
    ...data,
    appURL: window.location.origin,
    lang: currentLang(),
  });
}
```

- [ ] **Step 3: Add `forgotPassword`/`resetPassword` to the auth API**

In `admin/src/features/auth/api/auth.ts`, add to the `// Public` section (alongside `login`/`acceptInvite`):

```ts
export async function forgotPassword(email: string): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/forgot-password`, "POST", {
    email,
    appURL: window.location.origin,
    lang: currentLang(),
  });
  await parseResponse<void>(res, "Failed to request password reset");
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const res = await jsonFetch(`${ENDPOINT}/reset-password`, "POST", { token, password });
  await parseResponse<void>(res, "Failed to reset password");
}
```

- [ ] **Step 4: Lint and build**

```bash
cd admin
npm run lint
npm run build
```

Expected: clean (the new exports are unused by any component yet — that's fine, Task 11 wires them in; if the linter flags unused exports specifically, that rule doesn't apply to exported-from-a-module symbols, only local unused vars, so this should already be clean).

- [ ] **Step 5: Commit**

```bash
git add admin/src/features/users/api/users.ts admin/src/features/auth/api/auth.ts
git commit -m "feat(admin): forward active language to invite and new password-reset endpoints"
```

---

### Task 10: admin/ — i18n copy for forgot-password / reset-password pages

**Files:**
- Modify: `admin/src/i18n/translations/pt.ts`
- Modify: `admin/src/i18n/translations/en.ts`
- Modify: `admin/src/i18n/translations/es.ts`

**Interfaces:**
- Produces: new dictionary sections `forgotPassword.*` and `resetPassword.*` (plus one new key `signIn.forgotPasswordLink`), present identically-shaped in all three files — consumed by Task 11's new pages and Task 12's `SignIn.tsx` change.

- [ ] **Step 1: Add to `pt.ts`**

Add `forgotPasswordLink` to the existing `signIn` section:

```ts
  signIn: {
    subtitle: 'Entre na sua conta para continuar',
    emailLabel: 'E-mail',
    emailPlaceholder: 'seu@email.com',
    passwordLabel: 'Senha',
    passwordPlaceholder: '••••••••',
    submitButton: 'Entrar',
    submittingButton: 'Entrando...',
    welcomeToast: 'Bem-vindo ao {{appName}}!',
    welcomeDescription: 'Acesso liberado com sucesso.',
    failedTitle: 'Falha ao entrar',
    failedDescription: 'E-mail ou senha incorretos.',
    forgotPasswordLink: 'Esqueceu sua senha?',
  },
```

Add two new top-level sections, directly after the existing `acceptInvite` section:

```ts
  forgotPassword: {
    title: 'Recuperar senha',
    subtitle: 'Informe seu e-mail e enviaremos um link para redefinir sua senha.',
    emailLabel: 'E-mail',
    emailPlaceholder: 'seu@email.com',
    submitButton: 'Enviar link',
    submittingButton: 'Enviando...',
    successMessage: 'Se esse e-mail existir em nossa base, um link de redefinição foi enviado.',
    genericError: 'Erro ao solicitar redefinição de senha.',
    backToSignIn: 'Voltar para o login',
  },
  resetPassword: {
    invalidLink: 'Link de redefinição inválido ou expirado.',
    passwordTooShort: 'A senha deve ter pelo menos 8 caracteres.',
    passwordMismatch: 'As senhas não coincidem.',
    genericError: 'Erro ao redefinir senha.',
    title: 'Redefinir senha',
    subtitle: 'Escolha uma nova senha para acessar o sistema.',
    successMessage: 'Senha redefinida! Redirecionando para o login...',
    newPasswordLabel: 'Nova senha',
    newPasswordPlaceholder: 'Mínimo 8 caracteres',
    confirmPasswordLabel: 'Confirmar senha',
    confirmPasswordPlaceholder: 'Repita a senha',
    confirmButton: 'Redefinir senha',
  },
```

- [ ] **Step 2: Add the same shape to `en.ts`**

```ts
  signIn: {
    // ...existing keys unchanged...
    forgotPasswordLink: 'Forgot your password?',
  },
```

```ts
  forgotPassword: {
    title: 'Recover password',
    subtitle: "Enter your email and we'll send you a link to reset your password.",
    emailLabel: 'Email',
    emailPlaceholder: 'you@example.com',
    submitButton: 'Send link',
    submittingButton: 'Sending...',
    successMessage: "If that email exists in our system, a reset link has been sent.",
    genericError: 'Error requesting password reset.',
    backToSignIn: 'Back to sign in',
  },
  resetPassword: {
    invalidLink: 'Invalid or expired reset link.',
    passwordTooShort: 'Password must be at least 8 characters long.',
    passwordMismatch: "Passwords don't match.",
    genericError: 'Error resetting password.',
    title: 'Reset password',
    subtitle: 'Choose a new password to access the system.',
    successMessage: 'Password reset! Redirecting to sign in...',
    newPasswordLabel: 'New password',
    newPasswordPlaceholder: 'At least 8 characters',
    confirmPasswordLabel: 'Confirm password',
    confirmPasswordPlaceholder: 'Repeat the password',
    confirmButton: 'Reset password',
  },
```

- [ ] **Step 3: Add the same shape to `es.ts`**

```ts
  signIn: {
    // ...existing keys unchanged...
    forgotPasswordLink: '¿Olvidaste tu contraseña?',
  },
```

```ts
  forgotPassword: {
    title: 'Recuperar contraseña',
    subtitle: 'Ingresa tu correo y te enviaremos un enlace para restablecer tu contraseña.',
    emailLabel: 'Correo electrónico',
    emailPlaceholder: 'tu@correo.com',
    submitButton: 'Enviar enlace',
    submittingButton: 'Enviando...',
    successMessage: 'Si ese correo existe en nuestro sistema, se ha enviado un enlace de restablecimiento.',
    genericError: 'Error al solicitar el restablecimiento de contraseña.',
    backToSignIn: 'Volver al inicio de sesión',
  },
  resetPassword: {
    invalidLink: 'Enlace de restablecimiento inválido o expirado.',
    passwordTooShort: 'La contraseña debe tener al menos 8 caracteres.',
    passwordMismatch: 'Las contraseñas no coinciden.',
    genericError: 'Error al restablecer la contraseña.',
    title: 'Restablecer contraseña',
    subtitle: 'Elige una nueva contraseña para acceder al sistema.',
    successMessage: '¡Contraseña restablecida! Redirigiendo al inicio de sesión...',
    newPasswordLabel: 'Nueva contraseña',
    newPasswordPlaceholder: 'Mínimo 8 caracteres',
    confirmPasswordLabel: 'Confirmar contraseña',
    confirmPasswordPlaceholder: 'Repite la contraseña',
    confirmButton: 'Restablecer contraseña',
  },
```

- [ ] **Step 4: Type-check**

```bash
cd admin
npm run build
```

Expected: clean — `DictKey` is derived from `typeof pt`, so `en.ts`/`es.ts` having a mismatched shape vs `pt.ts` would surface as a TypeScript error here (`Dict` type is keyed off `pt` specifically per `LanguageContext.ts`).

- [ ] **Step 5: Commit**

```bash
git add admin/src/i18n/translations/
git commit -m "feat(admin): add forgot-password/reset-password copy in pt/en/es"
```

---

### Task 11: admin/ — `ForgotPasswordPage` and `ResetPasswordPage` components

**Files:**
- Create: `admin/src/features/auth/components/ForgotPasswordPage.tsx`
- Create: `admin/src/features/auth/components/ResetPasswordPage.tsx`
- Modify: `admin/src/features/auth/components/index.ts`

**Interfaces:**
- Consumes: `forgotPassword(email)`, `resetPassword(token, password)` (Task 9), `useLanguage()` → `t()` (existing `@/i18n`), `forgotPassword.*`/`resetPassword.*` translation keys (Task 10).
- Produces: `ForgotPasswordPage`, `ResetPasswordPage` React components, exported from the `components` barrel — consumed by Task 12's routing.

- [ ] **Step 1: Create `ForgotPasswordPage.tsx`**

Modeled directly on the existing `AcceptInvitePage.tsx` (same visual shell, same state-machine shape: idle → submitting → success/error):

```tsx
import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { forgotPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";

export function ForgotPasswordPage() {
    const { t } = useLanguage();

    const [email, setEmail] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    const handleSubmit = async () => {
        setError(null);
        setIsLoading(true);
        try {
            await forgotPassword(email);
            setSuccess(true);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('forgotPassword.genericError'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Flex minH="100vh" align="center" justify="center" bg="bg">
            <Box
                w="full" maxW="400px" mx={4}
                bg="surface" borderRadius="2xl"
                border="1px solid" borderColor="border"
                shadow="sm" p={8}
            >
                <Stack gap={6}>
                    <Stack gap={1}>
                        <Text fontSize="xl" fontWeight="700" color="text">
                            {t('forgotPassword.title')}
                        </Text>
                        <Text fontSize="sm" color="muted">
                            {t('forgotPassword.subtitle')}
                        </Text>
                    </Stack>

                    {success ? (
                        <Box
                            bg={{ _light: "pasture.50", _dark: "pasture.900" }} border="1px solid" borderColor={{ _light: "pasture.200", _dark: "pasture.700" }}
                            borderRadius="lg" px={4} py={3}
                        >
                            <Text fontSize="sm" color={{ _light: "pasture.700", _dark: "pasture.300" }} fontWeight="500">
                                {t('forgotPassword.successMessage')}
                            </Text>
                        </Box>
                    ) : (
                        <>
                            <Field.Root>
                                <Field.Label>{t('forgotPassword.emailLabel')}</Field.Label>
                                <Input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder={t('forgotPassword.emailPlaceholder')}
                                    disabled={isLoading}
                                    onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                                />
                            </Field.Root>

                            {error && (
                                <Box
                                    bg={{ _light: "red.50", _dark: "red.900" }} border="1px solid" borderColor={{ _light: "red.200", _dark: "red.700" }}
                                    borderRadius="lg" px={4} py={3}
                                >
                                    <Text fontSize="sm" color={{ _light: "red.600", _dark: "red.300" }}>{error}</Text>
                                </Box>
                            )}

                            <Button
                                bg={{ _light: "pasture.500", _dark: "pasture.400" }} color={{ _light: "white", _dark: "gray.900" }}
                                _hover={{ bg: { _light: "pasture.600", _dark: "pasture.300" } }}
                                onClick={handleSubmit}
                                loading={isLoading}
                                loadingText={t('forgotPassword.submittingButton')}
                                disabled={!email}
                                w="full"
                            >
                                {t('forgotPassword.submitButton')}
                            </Button>
                        </>
                    )}

                    <Text
                        as={RouterLink}
                        to="/sign-in"
                        fontSize="sm"
                        color="muted"
                        textAlign="center"
                        _hover={{ color: "text" }}
                    >
                        {t('forgotPassword.backToSignIn')}
                    </Text>
                </Stack>
            </Box>
        </Flex>
    );
}
```

- [ ] **Step 2: Create `ResetPasswordPage.tsx`**

Modeled directly on `AcceptInvitePage.tsx` (nearly identical — same token-from-URL, password+confirm, success-then-redirect shape):

```tsx
import {
    Box,
    Flex,
    Text,
    Button,
    Input,
    Stack,
    Field,
} from "@chakra-ui/react";
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { resetPassword } from "@/features/auth";
import { useLanguage } from "@/i18n";

export function ResetPasswordPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get("token") ?? "";
    const { t } = useLanguage();

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    useEffect(() => {
        if (!token) setError(t('resetPassword.invalidLink'));
    }, [token, t]);

    const handleSubmit = async () => {
        setError(null);
        if (password.length < 8) {
            setError(t('resetPassword.passwordTooShort'));
            return;
        }
        if (password !== confirm) {
            setError(t('resetPassword.passwordMismatch'));
            return;
        }

        setIsLoading(true);
        try {
            await resetPassword(token, password);
            setSuccess(true);
            setTimeout(() => navigate("/sign-in"), 2500);
        } catch (err) {
            setError(err instanceof Error ? err.message : t('resetPassword.genericError'));
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Flex minH="100vh" align="center" justify="center" bg="bg">
            <Box
                w="full" maxW="400px" mx={4}
                bg="surface" borderRadius="2xl"
                border="1px solid" borderColor="border"
                shadow="sm" p={8}
            >
                <Stack gap={6}>
                    <Stack gap={1}>
                        <Text fontSize="xl" fontWeight="700" color="text">
                            {t('resetPassword.title')}
                        </Text>
                        <Text fontSize="sm" color="muted">
                            {t('resetPassword.subtitle')}
                        </Text>
                    </Stack>

                    {success ? (
                        <Box
                            bg={{ _light: "pasture.50", _dark: "pasture.900" }} border="1px solid" borderColor={{ _light: "pasture.200", _dark: "pasture.700" }}
                            borderRadius="lg" px={4} py={3}
                        >
                            <Text fontSize="sm" color={{ _light: "pasture.700", _dark: "pasture.300" }} fontWeight="500">
                                {t('resetPassword.successMessage')}
                            </Text>
                        </Box>
                    ) : (
                        <>
                            <Stack gap={4}>
                                <Field.Root>
                                    <Field.Label>{t('resetPassword.newPasswordLabel')}</Field.Label>
                                    <Input
                                        type="password"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder={t('resetPassword.newPasswordPlaceholder')}
                                        disabled={!token || isLoading}
                                    />
                                </Field.Root>
                                <Field.Root>
                                    <Field.Label>{t('resetPassword.confirmPasswordLabel')}</Field.Label>
                                    <Input
                                        type="password"
                                        value={confirm}
                                        onChange={(e) => setConfirm(e.target.value)}
                                        placeholder={t('resetPassword.confirmPasswordPlaceholder')}
                                        disabled={!token || isLoading}
                                        onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                                    />
                                </Field.Root>
                            </Stack>

                            {error && (
                                <Box
                                    bg={{ _light: "red.50", _dark: "red.900" }} border="1px solid" borderColor={{ _light: "red.200", _dark: "red.700" }}
                                    borderRadius="lg" px={4} py={3}
                                >
                                    <Text fontSize="sm" color={{ _light: "red.600", _dark: "red.300" }}>{error}</Text>
                                </Box>
                            )}

                            <Button
                                bg={{ _light: "pasture.500", _dark: "pasture.400" }} color={{ _light: "white", _dark: "gray.900" }}
                                _hover={{ bg: { _light: "pasture.600", _dark: "pasture.300" } }}
                                onClick={handleSubmit}
                                loading={isLoading}
                                disabled={!token}
                                w="full"
                            >
                                {t('resetPassword.confirmButton')}
                            </Button>
                        </>
                    )}
                </Stack>
            </Box>
        </Flex>
    );
}
```

- [ ] **Step 3: Export both from the components barrel**

In `admin/src/features/auth/components/index.ts`, add in alphabetical position (matching the file's existing sort order):

```ts
export * from "./AcceptInvitePage";
export * from "./DeleteAccountDialog";
export * from "./ForgotPasswordPage";
export * from "./GuestRoute";
export * from "./ProfilePage";
export * from "./ProtectedRoute";
export * from "./RemoveAvatarDialog";
export * from "./ResetPasswordPage";
export * from "./SignIn";
export * from "./SignUp";
```

- [ ] **Step 4: Lint and build**

```bash
cd admin
npm run lint
npm run build
```

Expected: clean — `forgotPassword.genericError` is already defined in all three dictionaries from Task 10, so `DictKey` includes it and `ForgotPasswordPage.tsx`'s `t('forgotPassword.genericError')` call type-checks without a cast.

- [ ] **Step 5: Commit**

```bash
git add admin/src/features/auth/components/ForgotPasswordPage.tsx admin/src/features/auth/components/ResetPasswordPage.tsx admin/src/features/auth/components/index.ts
git commit -m "feat(admin): add ForgotPasswordPage and ResetPasswordPage"
```

---

### Task 12: admin/ — routing and sign-in link

**Files:**
- Modify: `admin/src/App.tsx`
- Modify: `admin/src/features/auth/components/SignIn.tsx`

**Interfaces:**
- Consumes: `ForgotPasswordPage`, `ResetPasswordPage` (Task 11), `signIn.forgotPasswordLink` (Task 10).

- [ ] **Step 1: Add the two routes**

In `admin/src/App.tsx`:

```tsx
import { ProtectedRoute, GuestRoute, SignIn, AcceptInvitePage, ForgotPasswordPage, ResetPasswordPage, ProfilePage } from '@/features/auth'
```

```tsx
            <Route element={<GuestRoute />}>
                <Route path="/sign-in" element={<SignIn />} />
                <Route path="/accept-invite" element={<AcceptInvitePage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>
```

- [ ] **Step 2: Add the "forgot password?" link to `SignIn.tsx`**

Add the import:

```tsx
import { useNavigate, Link as RouterLink } from "react-router-dom";
```

(replacing the existing `import { useNavigate } from "react-router-dom";` line — `useNavigate` is already imported, just add `Link as RouterLink` to the same import.)

Add the link directly below the password field's `Field.Root`, inside the `form`'s `VStack`, before the submit `Button`:

```tsx
                            <Text
                                as={RouterLink}
                                to="/forgot-password"
                                fontSize="xs"
                                color="muted"
                                alignSelf="flex-end"
                                _hover={{ color: "text" }}
                            >
                                {t('signIn.forgotPasswordLink')}
                            </Text>

                            <Button
```

(i.e. inserted immediately before the existing `<Button type="submit" ...>` block.)

- [ ] **Step 3: Lint and build**

```bash
cd admin
npm run lint
npm run build
```

Expected: clean.

- [ ] **Step 4: Manual verification in a browser**

```bash
cd admin
npm run dev
```

Open the dev server URL, go to `/sign-in`, confirm the "forgot password?" link appears and navigates to `/forgot-password`; submit an email and confirm the success message renders; navigate to `/reset-password?token=anything` and confirm the form renders (it'll show `resetPassword.invalidLink`-driven error state once submitted against a fake token, which is expected without a real backend token). Switch the language picker in the TopBar between pt/en/es and confirm both new pages' copy changes accordingly. Stop the dev server when done.

- [ ] **Step 5: Commit**

```bash
git add admin/src/App.tsx admin/src/features/auth/components/SignIn.tsx
git commit -m "feat(admin): wire forgot-password/reset-password routes and sign-in link"
```

---

### Task 13: Full-stack final verification

**Files:** none (verification only).

- [ ] **Step 1: Backend**

```bash
cd api
go build ./...
go vet ./...
go test ./... -race
```

Expected: all clean.

- [ ] **Step 2: Frontend**

```bash
cd admin
npm run lint
npm run build
```

Expected: all clean.

- [ ] **Step 3: End-to-end manual pass with a real running stack**

```bash
cd api && ./run.sh
```

In another terminal, ensure `.env` has `RESEND_API_KEY`/`EMAIL_FROM` unset (or a real test key, if available) and `AllowedInviteOrigins` includes the admin/ dev origin, then:

```bash
cd admin && npm run dev
```

In the browser: sign in as the owner, invite a new staff user with each of the three languages selected in the TopBar picker in turn, and confirm (via server logs, since `RESEND_API_KEY` is likely unset in dev — the "warn: skipping ... email" log line will show the subject would-have-been-sent) that the subject line text differs per language. Then use `/forgot-password` and `/reset-password?token=<real token from DB or logs>` end-to-end for one user to confirm the full recovery flow works, sessions get revoked (verify by checking the user's other open session gets logged out), and the stale invite token (if any) is cleared from the `users` row afterward.

```bash
cd api && ./run.sh down
```

- [ ] **Step 4: Final commit (if anything was fixed during verification)**

```bash
git status
# If clean, nothing to do. If manual verification surfaced fixes, commit them
# with a message describing what verification step caught the issue.
```
