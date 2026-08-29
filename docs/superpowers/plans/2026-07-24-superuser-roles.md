# Superuser Roles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the singleton `system_config.owner_id`/"transfer ownership" model with a plural `users.is_superuser` flag, self-only profile editing, and a mobile-visible superuser indicator.

**Architecture:** `is_superuser` becomes a plain column on `users`, selected alongside every other user field by the existing `GetUserByID`/`GetUserByEmail`/`ListUsers`/`CreateUser`/`UpdateUser` queries. This eliminates every "look up the singleton owner id, then compare" round trip scattered across login/register/`/auth/me`/session-resolution — those collapse into reading a field already present on the row the caller fetched anyway. Authorization becomes three small rules layered on the existing `UserService`: promote (superuser → any plain user), demote/delete-a-superuser (self only, blocked if last), edit-profile (self only, no exceptions).

**Tech Stack:** Go 1.25 (api/), sqlc, goose migrations, pgx/v5; Vite+React 19+TS+Chakra 3 (admin/).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-24-superuser-roles-design.md` — read it first, this plan implements it verbatim.
- Rename `IsOwner`/`is_owner` → `IsSuperuser`/`is_superuser` everywhere in production code (Go structs/JSON tags, TS types/props). Test-fixture-only names (`ownerEmail`, `loginOwner`, `TestAuth_OwnerLoginAndMe` in `integration_test.go`) are left as-is — they're internal test vocabulary, not part of the renamed API surface, and renaming them is unnecessary churn.
- No general permission system. No restriction beyond "self only" on profile edits. No per-action grants.
- `api/.env` is never touched by an agent (user's standing global rule) — Task 2 edits `example.env` only and ends with an explicit manual instruction for the human to update `.env` themselves.
- Every write in `internal/user`/`internal/system` follows the existing pattern: `tx, err := s.db.Begin(ctx)` → `qtx := sqlc.New(tx)` → business logic → `qtx.CreateEvent(...)` (same tx) → `tx.Commit(ctx)` → `s.e.Broadcast(event)`. Follow it exactly for `PromoteUser`/`DemoteUser`.
- Run from `api/`: `go build ./...`, `go vet ./...`, `go test ./...`, `gofmt -l .` (must be empty). Run from `admin/`: `npx tsc --noEmit`, `npm run lint`, `npm test -- --run`.
- Integration tests (`api/internal/server/integration_test.go`) are gated by `//go:build integration` — not run by plain `go test ./...`. Compile-check them with `go vet -tags integration ./...`; running them for real needs a live Postgres via `testutil.Setup` (same one `./run.sh migrate` uses — start with `podman start postgres` or let `./run.sh` bring it up, stop with `podman stop postgres` when done, per this repo's convention of not leaving services running).

---

### Task 1: Migration — `users.is_superuser`, drop `role`, drop `system_config`

**Files:**
- Create: `api/internal/db/migrations/00017_add_is_superuser_drop_system_config.sql`

**Interfaces:**
- Produces: `users.is_superuser boolean not null default false` — every later task's queries select this column.

- [ ] **Step 1: Write the migration**

```sql
-- +goose Up
ALTER TABLE users
ADD COLUMN is_superuser BOOLEAN NOT NULL DEFAULT false,
DROP COLUMN IF EXISTS role;

DROP TABLE IF EXISTS system_config;

-- +goose Down
ALTER TABLE users
DROP COLUMN IF EXISTS is_superuser,
ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';

CREATE TABLE system_config (
    owner_id UUID NOT NULL REFERENCES users(id),
    owner_notified_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX only_one_system_config ON system_config ((true));
```

- [ ] **Step 2: Apply it against the local dev DB**

Run (from `api/`): `./run.sh migrate`
Expected: log line `OK   00017_add_is_superuser_drop_system_config.sql` and `successfully migrated database to version: 17`.

- [ ] **Step 3: Stop the DB container**

Run: `podman stop postgres`

- [ ] **Step 4: Commit**

```bash
git add api/internal/db/migrations/00017_add_is_superuser_drop_system_config.sql
git commit -m "feat(db): add users.is_superuser, drop role and system_config"
```

---

### Task 2: Rename OWNER_* → SUPERUSER_* (config, example.env)

**Files:**
- Modify: `api/config/config.go:68-69` (struct fields), `api/config/config.go:188-189` (env reads)
- Modify: `api/example.env:19-20`

**Interfaces:**
- Produces: `config.Config.SuperuserEmail`, `config.Config.SuperuserPassword` — consumed by Task 4 (`internal/system`).

- [ ] **Step 1: Rename the struct fields**

In `api/config/config.go`, replace:

```go
	OwnerEmail    string
	OwnerPassword string
```

with:

```go
	SuperuserEmail    string
	SuperuserPassword string
```

- [ ] **Step 2: Rename the env var reads**

In the same file, replace:

```go
		OwnerEmail:    os.Getenv("OWNER_EMAIL"),
		OwnerPassword: os.Getenv("OWNER_PASSWORD"),
```

with:

```go
		SuperuserEmail:    os.Getenv("SUPERUSER_EMAIL"),
		SuperuserPassword: os.Getenv("SUPERUSER_PASSWORD"),
```

- [ ] **Step 3: Update `example.env`**

In `api/example.env`, replace:

```
OWNER_EMAIL="owner@example.com"
OWNER_PASSWORD="change_me"
```

with:

```
SUPERUSER_EMAIL="owner@example.com"
SUPERUSER_PASSWORD="change_me"
```

- [ ] **Step 4: Verify it compiles**

Run (from `api/`): `go build ./...`
Expected: fails — `internal/system/service.go` still references `s.cfg.OwnerEmail`/`OwnerPassword`. That's expected; Task 4 fixes it. Do not treat this as a blocker for this task's commit — config.go and example.env are correct in isolation.

- [ ] **Step 5: Commit**

```bash
git add api/config/config.go api/example.env
git commit -m "feat(config): rename OWNER_EMAIL/PASSWORD to SUPERUSER_EMAIL/PASSWORD"
```

- [ ] **Step 6: Manual step — update your local `.env`**

This step is **not** performed by the implementing agent (global rule: never modify `.env`). Tell the user directly:

> Your local `api/.env` still has `OWNER_EMAIL`/`OWNER_PASSWORD`. Rename them to `SUPERUSER_EMAIL`/`SUPERUSER_PASSWORD` (same values) before running the API next — `example.env` has been updated, `.env` has not.

---

### Task 3: Rename `IsOwner` → `IsSuperuser` in shared auth plumbing

**Files:**
- Modify: `api/internal/auth/claims.go:13`
- Modify: `api/internal/auth/service.go:14`
- Modify: `api/internal/auth/jwt.go:14`

**Interfaces:**
- Consumes: nothing new.
- Produces: `auth.Claims.IsSuperuser` (json `is_superuser`), `auth.Subject.IsSuperuser` — consumed by Task 5 (`user/auth`) and Task 6 (`internal/user`, via `genericauth.GetSubjectIDFromContext` callers who don't need the flag, but `Subject`/`Claims` are shared types other packages construct).

- [ ] **Step 1: Rename the JWT claim field**

In `api/internal/auth/claims.go`, replace:

```go
type Claims struct {
	SubjectID   string `json:"subject_id"`
	SubjectType string `json:"subject_type"`
	IsOwner     bool   `json:"is_owner"`
	jwt.RegisteredClaims
}
```

with:

```go
type Claims struct {
	SubjectID   string `json:"subject_id"`
	SubjectType string `json:"subject_type"`
	IsSuperuser bool   `json:"is_superuser"`
	jwt.RegisteredClaims
}
```

- [ ] **Step 2: Rename the `Subject` field**

In `api/internal/auth/service.go`, replace:

```go
type Subject struct {
	ID      string
	Type    string
	IsOwner bool
}
```

with:

```go
type Subject struct {
	ID          string
	Type        string
	IsSuperuser bool
}
```

- [ ] **Step 3: Rename the field reference in token generation**

In `api/internal/auth/jwt.go`, replace:

```go
	claims := Claims{
		SubjectID:   subj.ID,
		SubjectType: subj.Type,
		IsOwner:     subj.IsOwner,
```

with:

```go
	claims := Claims{
		SubjectID:   subj.ID,
		SubjectType: subj.Type,
		IsSuperuser: subj.IsSuperuser,
```

- [ ] **Step 4: Commit** (this will not compile in isolation — `user/auth` and `partner_brands/auth` both construct `Subject{IsOwner: ...}`; Task 5 fixes `user/auth`, `partner_brands/auth`'s two `IsOwner: false` literals are fixed here too since they're one-line each)

Find and fix the two `partner_brands/auth` call sites (a brand session is never a superuser, so this is a straight rename, no logic change):

```bash
grep -rn "IsOwner: false" api/internal/partner_brands/auth
```

In both `api/internal/partner_brands/auth/store.go` and `api/internal/partner_brands/auth/service.go`, replace `IsOwner: false` with `IsSuperuser: false`.

```bash
cd api && go build ./... 2>&1 | grep -v "internal/system\|internal/user"
```

Expected: no output (everything except the packages Tasks 4/5 haven't touched yet compiles clean — `internal/system` and `internal/user/auth` errors are expected and fixed next).

```bash
git add api/internal/auth/claims.go api/internal/auth/service.go api/internal/auth/jwt.go api/internal/partner_brands/auth/store.go api/internal/partner_brands/auth/service.go
git commit -m "feat(auth): rename IsOwner to IsSuperuser in shared Claims/Subject"
```

---

### Task 4: `internal/my_errors` — add/remove/rename errors

**Files:**
- Modify: `api/internal/my_errors/errors.go:59-72` (var block), `:84-161` (`HTTPStatus`)

**Interfaces:**
- Produces: `myerrors.ErrCannotRemoveSuperuser`, `myerrors.ErrLastSuperuser`, `myerrors.ErrAlreadySuperuser` — consumed by Task 6 (`internal/user/service.go`).

- [ ] **Step 1: Replace the System/User error blocks**

Replace:

```go
	// System
	ErrEnvVarsMissing       = errors.New("owner not set and environment variables missing")
	ErrNoOwner              = errors.New("no owner exists to transfer from")
	ErrTransferUnauthorized = errors.New("only the current owner can transfer ownership")

	// User
	ErrUserNotFound           = errors.New("user not found")
	ErrEmailUnavailable       = errors.New("email already in use")
	ErrEmailRequired          = errors.New("email is required")
	ErrInvalidEmail           = errors.New("invalid email address")
	ErrCannotDeleteOwner      = errors.New("cannot delete the owner account")
	ErrForbidden              = errors.New("forbidden: insufficient permissions")
	ErrPasswordRequired       = errors.New("password is required")
	ErrInviteOriginNotAllowed = errors.New("appURL is not an allowed invite origin")
```

with:

```go
	// System
	ErrEnvVarsMissing = errors.New("superuser not set and environment variables missing")

	// User
	ErrUserNotFound           = errors.New("user not found")
	ErrEmailUnavailable       = errors.New("email already in use")
	ErrEmailRequired          = errors.New("email is required")
	ErrInvalidEmail           = errors.New("invalid email address")
	ErrCannotRemoveSuperuser  = errors.New("only a superuser can remove their own status or account, not a peer")
	ErrLastSuperuser          = errors.New("cannot remove the last remaining superuser")
	ErrAlreadySuperuser       = errors.New("user is already a superuser")
	ErrForbidden              = errors.New("forbidden: insufficient permissions")
	ErrPasswordRequired       = errors.New("password is required")
	ErrInviteOriginNotAllowed = errors.New("appURL is not an allowed invite origin")
```

- [ ] **Step 2: Update `HTTPStatus`**

Replace the 400 Bad Request case's `ErrCannotDeleteOwner, errors.Is(err, ErrNoOwner),` line:

```go
			errors.Is(err, ErrCannotDeleteOwner),
			errors.Is(err, ErrNoOwner),
```

with:

```go
			errors.Is(err, ErrCannotRemoveSuperuser),
			errors.Is(err, ErrLastSuperuser),
```

Remove `errors.Is(err, ErrTransferUnauthorized),` from the 403 Forbidden case, leaving:

```go
	// 403 Forbidden: Authorization / permission failures
	case errors.Is(err, ErrForbidden),
		errors.Is(err, ErrPartnerInactive):
		return http.StatusForbidden
```

Add `ErrAlreadySuperuser` to the 409 Conflict case:

```go
	// 409 Conflict: Resource state conflicts (e.g., uniqueness constraints)
	case errors.Is(err, ErrBrandCodeUnavailable),
		errors.Is(err, ErrCultivarNameUnavailable),
		errors.Is(err, ErrCultivarExists),
		errors.Is(err, ErrSlugUnavailable),
		errors.Is(err, ErrEmailUnavailable),
		errors.Is(err, ErrImageInUse),
		errors.Is(err, ErrImageHashExists),
		errors.Is(err, ErrAlreadySuperuser):
		return http.StatusConflict
```

- [ ] **Step 2: Run the existing error tests**

Run: `cd api && go test ./internal/my_errors/...`
Expected: check `errors_test.go` first — if it enumerates every error by name for the `HTTPStatus` switch, update any reference to `ErrCannotDeleteOwner`/`ErrNoOwner`/`ErrTransferUnauthorized` there too before this passes.

- [ ] **Step 3: Commit**

```bash
git add api/internal/my_errors/errors.go api/internal/my_errors/errors_test.go
git commit -m "feat(errors): replace ownership-transfer errors with superuser peer-protection errors"
```

---

### Task 5: `internal/system` — shrink to `InitializeSystem` only

**Files:**
- Modify: `api/internal/system/service.go` (full rewrite)
- Delete: `api/internal/system/handler.go`, `api/internal/system/dto.go`, `api/internal/system/mapper.go`

**Interfaces:**
- Consumes: `myerrors.ErrEnvVarsMissing` (Task 4), `config.Config.SuperuserEmail`/`SuperuserPassword` (Task 2), a new `sqlc.Querier.CountSuperusers` and `sqlc.Querier.SetUserSuperuser` (defined in Task 6 — this task's `go build` will fail until Task 6 lands; that's fine, commit anyway per the pattern in Task 2/3).
- Produces: `system.NewSystemService(q sqlc.Querier, a *userauth.UserAuthService, cfg *config.Config) *SystemService` — consumed by Task 8 (`routes.go`).

- [ ] **Step 1: Rewrite `service.go`**

```go
package system

import (
	"context"
	"fmt"

	"github.com/SamuelKrabbe/calculadora-spv/back/config"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	userauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/user/auth"
)

type SystemService struct {
	q   sqlc.Querier
	a   *userauth.UserAuthService
	cfg *config.Config
}

func NewSystemService(
	q sqlc.Querier,
	a *userauth.UserAuthService,
	cfg *config.Config,
) *SystemService {
	return &SystemService{q: q, a: a, cfg: cfg}
}

// InitializeSystem bootstraps the first superuser from SUPERUSER_EMAIL/
// SUPERUSER_PASSWORD on a fresh database. A no-op once any superuser exists.
func (s *SystemService) InitializeSystem(ctx context.Context) error {
	count, err := s.q.CountSuperusers(ctx)
	if err != nil {
		return fmt.Errorf("checking superuser existence: %w", err)
	}
	if count > 0 {
		return nil
	}

	email := s.cfg.SuperuserEmail
	password := s.cfg.SuperuserPassword

	if email == "" || password == "" {
		return myerrors.ErrEnvVarsMissing
	}

	newSuperuser, err := s.a.Register(ctx, email, password)
	if err != nil {
		return fmt.Errorf("registering initial superuser: %w", err)
	}

	if _, err := s.q.SetUserSuperuser(ctx, sqlc.SetUserSuperuserParams{
		ID:          newSuperuser.ID,
		IsSuperuser: true,
	}); err != nil {
		return fmt.Errorf("promoting initial superuser: %w", err)
	}

	return nil
}
```

- [ ] **Step 2: Delete the now-purposeless files**

```bash
git rm api/internal/system/handler.go api/internal/system/dto.go api/internal/system/mapper.go
```

- [ ] **Step 3: Commit** (will not build standalone — Task 6 supplies `CountSuperusers`/`SetUserSuperuser`, Task 8 removes the now-dangling `systemHandler`/routes wiring in `routes.go`)

```bash
git add api/internal/system/service.go
git commit -m "feat(system): shrink to InitializeSystem only, remove transfer-ownership"
```

---

### Task 6: `internal/user` — queries, model, promote/demote, authorization

This is the core task. Do it in the order below — each step depends on the previous one compiling.

**Files:**
- Modify: `api/internal/db/queries/users.sql` (add 2 queries, add `is_superuser` to 3 SELECT lists)
- Modify: `api/internal/user/model.go`, `api/internal/user/dto.go`, `api/internal/user/mapper.go`
- Modify: `api/internal/user/service.go`
- Modify: `api/internal/user/handler.go`
- Test: `api/internal/server/integration_test.go` (promote/demote/peer-protection tests — written and run against a live DB, see Global Constraints)

**Interfaces:**
- Produces: `sqlc.Querier.SetUserSuperuser(ctx, SetUserSuperuserParams{ID, IsSuperuser}) (sqlc.User, error)`, `sqlc.Querier.CountSuperusers(ctx) (int64, error)`, `UserService.PromoteUser(ctx, actorID, targetID uuid.UUID) (UserModel, error)`, `UserService.DemoteUser(ctx, actorID, targetID uuid.UUID) (UserModel, error)`, `UserHandler.PromoteUser`/`DemoteUser` (http.HandlerFunc-shaped methods) — consumed by Task 8 (`routes.go`).

- [ ] **Step 1: Add the new queries and extend the SELECT lists**

In `api/internal/db/queries/users.sql`, add `u.is_superuser` to the three joined SELECTs. `ListUsers`:

```sql
-- name: ListUsers :many
SELECT 
    u.id, u.name, u.email, u.password_hash, u.avatar_image_id, u.is_superuser, u.invite_token, u.invite_token_expires_at, u.created_at, u.updated_at,
    i.storage_key AS avatar_storage_key,
    i.mime_type   AS avatar_mime_type,
    i.width       AS avatar_width,
    i.height      AS avatar_height,
    i.hash        AS avatar_hash
FROM users u
LEFT JOIN images i ON u.avatar_image_id = i.id
ORDER BY u.created_at ASC;
```

`GetUserByID` (same column addition):

```sql
-- name: GetUserByID :one
SELECT 
    u.id, u.name, u.email, u.password_hash, u.avatar_image_id, u.is_superuser, u.invite_token, u.invite_token_expires_at, u.created_at, u.updated_at,
    i.storage_key AS avatar_storage_key,
    i.mime_type   AS avatar_mime_type,
    i.width       AS avatar_width,
    i.height      AS avatar_height,
    i.hash        AS avatar_hash
FROM users u
LEFT JOIN images i ON u.avatar_image_id = i.id
WHERE u.id = $1;
```

`GetUserByEmail` (same column addition):

```sql
-- name: GetUserByEmail :one
SELECT 
    u.id, u.name, u.email, u.password_hash, u.avatar_image_id, u.is_superuser, u.invite_token, u.invite_token_expires_at, u.created_at, u.updated_at,
    i.storage_key AS avatar_storage_key,
    i.mime_type   AS avatar_mime_type,
    i.width       AS avatar_width,
    i.height      AS avatar_height,
    i.hash        AS avatar_hash
FROM users u
LEFT JOIN images i ON u.avatar_image_id = i.id
WHERE u.email = $1;
```

Add two new queries at the end of the file:

```sql
-- name: SetUserSuperuser :one
UPDATE users
SET is_superuser = $2, updated_at = NOW()
WHERE id = $1
RETURNING *;

-- name: CountSuperusers :one
SELECT count(*) FROM users WHERE is_superuser = true;
```

(`CreateUser`, `UpdateUser`, `RestoreInvitedUser` all use `RETURNING *` — they pick up `is_superuser` automatically, no change needed. `GetUserByEmailForAuth`, `AcceptUserInvite`, `ResetUserPassword`, `DeleteUser` don't return full user rows — unaffected.)

- [ ] **Step 2: Regenerate sqlc**

Run (from `api/`): `sqlc generate`
Expected: no output. Verify:

```bash
grep -n "SetUserSuperuser\|CountSuperusers" api/internal/db/sqlc/users.sql.go
```

Expected: both functions present, `CountSuperusers` returns `(int64, error)`.

- [ ] **Step 3: Add `IsSuperuser` to `UserModel`/`UserResponse` and thread it through every mapper**

In `api/internal/user/model.go`, replace:

```go
type UserModel struct {
	ID                   uuid.UUID
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *image.ImageSummaryModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
```

with:

```go
type UserModel struct {
	ID                   uuid.UUID
	IsSuperuser          bool
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *image.ImageSummaryModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
```

In `api/internal/user/dto.go`, replace:

```go
type UserResponse struct {
	ID            string                      `json:"id"`
	Name          *string                     `json:"name,omitempty"`
	Email         string                      `json:"email"`
	AvatarImageID *string                     `json:"avatar_image_id,omitempty"`
	AvatarImage   *image.ImageSummaryResponse `json:"avatar_image,omitempty"`
	CreatedAt     string                      `json:"created_at"`
	Pending       bool                        `json:"pending"`
}
```

with:

```go
type UserResponse struct {
	ID            string                      `json:"id"`
	IsSuperuser   bool                        `json:"is_superuser"`
	Name          *string                     `json:"name,omitempty"`
	Email         string                      `json:"email"`
	AvatarImageID *string                     `json:"avatar_image_id,omitempty"`
	AvatarImage   *image.ImageSummaryResponse `json:"avatar_image,omitempty"`
	CreatedAt     string                      `json:"created_at"`
	Pending       bool                        `json:"pending"`
}
```

In `api/internal/user/mapper.go`, add `IsSuperuser` to `ToResponse` and all four `From*` functions — every occurrence follows the same shape, e.g.:

```go
func ToResponse(u UserModel) UserResponse {
	return UserResponse{
		ID:            u.ID.String(),
		IsSuperuser:   u.IsSuperuser,
		Name:          u.Name,
		Email:         u.Email,
		AvatarImageID: helpers.UUIDPtrToStringPtr(u.AvatarImageID),
		AvatarImage:   image.ToSummaryResponse(u.AvatarImage),
		CreatedAt:     u.CreatedAt.Format(time.RFC3339),
		Pending:       u.InviteToken != nil,
	}
}
```

`FromCreateOrUpdateRow` gains `IsSuperuser: dbUser.IsSuperuser,` after `ID:`. `FromGetByIDRow` and `FromGetByEmailRow` gain `IsSuperuser: row.IsSuperuser,` after `ID:`. `FromListRows`' loop body gains the same line after `ID:` inside the `UserModel{...}` literal.

- [ ] **Step 4: Verify the data-layer changes compile**

Run: `cd api && go build ./internal/user/... ./internal/db/...`
Expected: no output (service.go/handler.go don't reference `IsSuperuser` yet — this only checks model/dto/mapper/queries).

- [ ] **Step 5: Rewrite authorization in `service.go`**

Replace the `isOwner` helper:

```go
func (s *UserService) isOwner(qtx *sqlc.Queries, ctx context.Context, actorID uuid.UUID) error {
	ownerID, err := qtx.GetSystemOwnerID(ctx)
	if err != nil {
		return fmt.Errorf("getting owner id: %w", err)
	}
	if actorID != ownerID {
		return myerrors.ErrForbidden
	}
	return nil
}
```

with:

```go
func (s *UserService) requireSuperuser(qtx *sqlc.Queries, ctx context.Context, actorID uuid.UUID) error {
	isSuperuser, err := qtx.GetUserByID(ctx, actorID)
	if err != nil {
		return fmt.Errorf("checking superuser status: %w", err)
	}
	if !isSuperuser.IsSuperuser {
		return myerrors.ErrForbidden
	}
	return nil
}
```

In `CreateInvitedUser`, replace `if err := s.isOwner(qtx, ctx, actorID); err != nil {` with `if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {`.

In `UpdateUser`, replace the entire owner-exception block:

```go
	// Authorization: a user may update their own profile; updating someone
	// else's account (including password) is restricted to the owner.
	if actorID != id {
		if err := s.isOwner(qtx, ctx, actorID); err != nil {
			if newImgModel != nil {
				_ = s.img.DeleteImage(ctx, newImgModel.ID)
			}
			return UserModel{}, err
		}
	}
```

with:

```go
	// Authorization: strictly self-service, no exceptions. Password/email
	// recovery for someone else goes through the forgot-password flow, not
	// an admin override.
	if actorID != id {
		if newImgModel != nil {
			_ = s.img.DeleteImage(ctx, newImgModel.ID)
		}
		return UserModel{}, myerrors.ErrForbidden
	}
```

In `DeleteUser`, replace:

```go
	if !isSelf {
		if err := s.isOwner(qtx, ctx, actorID); err != nil {
			return err
		}
	}

	if err := s.isOwner(qtx, ctx, userID); err == nil {
		return myerrors.ErrCannotDeleteOwner
	}
```

with:

```go
	if !isSelf {
		if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {
			return err
		}
		if user.IsSuperuser {
			return myerrors.ErrCannotRemoveSuperuser
		}
	} else if user.IsSuperuser {
		count, err := qtx.CountSuperusers(ctx)
		if err != nil {
			return fmt.Errorf("counting superusers: %w", err)
		}
		if count <= 1 {
			return myerrors.ErrLastSuperuser
		}
	}
```

(`user` here is already the `qtx.GetUserByID(ctx, userID)` result fetched a few lines above in the existing function — it now carries `IsSuperuser` for free per Step 3.)

- [ ] **Step 6: Add `PromoteUser` and `DemoteUser`**

Add these two methods to `service.go`, after `DeleteUser`:

```go
// PromoteUser grants superuser status to a plain user. Any superuser may
// call this on anyone who isn't already a superuser.
func (s *UserService) PromoteUser(ctx context.Context, actorID, targetID uuid.UUID) (UserModel, error) {
	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	if err := s.requireSuperuser(qtx, ctx, actorID); err != nil {
		return UserModel{}, err
	}

	target, err := qtx.GetUserByID(ctx, targetID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return UserModel{}, myerrors.ErrUserNotFound
		}
		return UserModel{}, fmt.Errorf("getting target user: %w", err)
	}
	if target.IsSuperuser {
		return UserModel{}, myerrors.ErrAlreadySuperuser
	}

	dbUser, err := qtx.SetUserSuperuser(ctx, sqlc.SetUserSuperuserParams{ID: targetID, IsSuperuser: true})
	if err != nil {
		return UserModel{}, fmt.Errorf("promoting user: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_promoted",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return UserModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromCreateOrUpdateRow(dbUser), nil
}

// DemoteUser strips superuser status. Self only — a superuser can step
// themselves down, but can't touch another superuser's status. Blocked if
// the actor is the only remaining superuser.
func (s *UserService) DemoteUser(ctx context.Context, actorID, targetID uuid.UUID) (UserModel, error) {
	if actorID != targetID {
		return UserModel{}, myerrors.ErrForbidden
	}

	tx, err := s.db.Begin(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("starting transaction: %w", err)
	}
	defer tx.Rollback(ctx)

	qtx := sqlc.New(tx)

	count, err := qtx.CountSuperusers(ctx)
	if err != nil {
		return UserModel{}, fmt.Errorf("counting superusers: %w", err)
	}
	if count <= 1 {
		return UserModel{}, myerrors.ErrLastSuperuser
	}

	dbUser, err := qtx.SetUserSuperuser(ctx, sqlc.SetUserSuperuserParams{ID: targetID, IsSuperuser: false})
	if err != nil {
		return UserModel{}, fmt.Errorf("demoting user: %w", err)
	}

	event, err := qtx.CreateEvent(ctx, sqlc.CreateEventParams{
		Type:      "user_demoted",
		Entity:    "users",
		CreatedBy: actorID,
	})
	if err != nil {
		return UserModel{}, fmt.Errorf("creating event: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return UserModel{}, fmt.Errorf("committing transaction: %w", err)
	}

	s.e.Broadcast(event)
	return FromCreateOrUpdateRow(dbUser), nil
}
```

- [ ] **Step 7: Add handlers**

In `api/internal/user/handler.go`, add after `DeleteUser`:

```go
func (h *UserHandler) PromoteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	targetID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.PromoteUser(r.Context(), actorID, targetID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(user))
}

func (h *UserHandler) DemoteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	targetID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.DemoteUser(r.Context(), actorID, targetID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(user))
}
```

- [ ] **Step 8: Compile-check** (routes.go still references the old wiring — Task 8 fixes that; this step just confirms `internal/user` and `internal/system` themselves are correct)

```bash
cd api && go build ./internal/user/... ./internal/system/... ./internal/user/auth/...
```

Expected: errors only from `internal/user/auth` (Task 7 hasn't run yet) — no errors from `internal/user` or `internal/system` themselves.

- [ ] **Step 9: Commit**

```bash
git add api/internal/db/queries/users.sql api/internal/db/sqlc/ api/internal/user/model.go api/internal/user/dto.go api/internal/user/mapper.go api/internal/user/service.go api/internal/user/handler.go
git commit -m "feat(user): add is_superuser to user rows, promote/demote, self-only edits"
```

---

### Task 7: `internal/user/auth` — rename and simplify

**Files:**
- Modify: `api/internal/user/auth/model.go`, `api/internal/user/auth/dto.go`, `api/internal/user/auth/mapper.go`, `api/internal/user/auth/service.go`, `api/internal/user/auth/store.go`

**Interfaces:**
- Consumes: `sqlc.GetUserByEmailRow.IsSuperuser`, `sqlc.GetUserByIDRow.IsSuperuser`, `sqlc.User.IsSuperuser` (Task 6), `auth.Subject.IsSuperuser` (Task 3).
- Produces: `userauth.AuthUserModel.IsSuperuser`, `userauth.AuthUserResponse.IsSuperuser` (json `is_superuser`, `ownership_ack_pending` **removed entirely**) — consumed by Task 8 (`routes.go`'s `handleSessionMe`).

- [ ] **Step 1: Simplify `model.go`**

Replace:

```go
type AuthUserModel struct {
	ID      uuid.UUID
	IsOwner bool
	// OwnershipAckPending is true only for the current owner who hasn't yet
	// seen the "you're now the owner" notice — set by handleSessionMe alone,
	// since that's the one endpoint every session hits on login/reload.
	OwnershipAckPending  bool
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *image.ImageSummaryModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
```

with:

```go
type AuthUserModel struct {
	ID                   uuid.UUID
	IsSuperuser          bool
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *image.ImageSummaryModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
```

- [ ] **Step 2: Simplify `dto.go`**

Replace:

```go
type AuthUserResponse struct {
	ID                  string                      `json:"id"`
	IsOwner             bool                        `json:"is_owner"`
	OwnershipAckPending bool                        `json:"ownership_ack_pending"`
	Name                *string                     `json:"name,omitempty"`
```

with:

```go
type AuthUserResponse struct {
	ID          string                      `json:"id"`
	IsSuperuser bool                        `json:"is_superuser"`
	Name        *string                     `json:"name,omitempty"`
```

(leave the remaining fields — `Email`, `AvatarImageID`, `AvatarImage`, `CreatedAt` — untouched.)

- [ ] **Step 3: Simplify `mapper.go`**

Replace `ToAuthUserResponse`:

```go
func ToAuthUserResponse(u AuthUserModel) AuthUserResponse {
	return AuthUserResponse{
		ID:                  u.ID.String(),
		IsOwner:             u.IsOwner,
		OwnershipAckPending: u.OwnershipAckPending,
		Name:                u.Name,
		Email:               u.Email,
		AvatarImageID:       helpers.UUIDPtrToStringPtr(u.AvatarImageID),
		AvatarImage:         image.ToSummaryResponse(u.AvatarImage),
		CreatedAt:           u.CreatedAt,
	}
}
```

with:

```go
func ToAuthUserResponse(u AuthUserModel) AuthUserResponse {
	return AuthUserResponse{
		ID:            u.ID.String(),
		IsSuperuser:   u.IsSuperuser,
		Name:          u.Name,
		Email:         u.Email,
		AvatarImageID: helpers.UUIDPtrToStringPtr(u.AvatarImageID),
		AvatarImage:   image.ToSummaryResponse(u.AvatarImage),
		CreatedAt:     u.CreatedAt,
	}
}
```

Drop the `isOwner bool` parameter from all three `From*` functions — they now read the column directly off the row. Replace:

```go
func FromDBUserToAuthUserModel(dbUser sqlc.User, isOwner bool) AuthUserModel {
	return AuthUserModel{
		ID:                   dbUser.ID,
		IsOwner:              isOwner,
		Name:                 dbUser.Name,
```

with:

```go
func FromDBUserToAuthUserModel(dbUser sqlc.User) AuthUserModel {
	return AuthUserModel{
		ID:                   dbUser.ID,
		IsSuperuser:          dbUser.IsSuperuser,
		Name:                 dbUser.Name,
```

Replace:

```go
func FromGetUserByEmailRowToAuthUserModel(row sqlc.GetUserByEmailRow, isOwner bool) AuthUserModel {
	return AuthUserModel{
		ID:            row.ID,
		IsOwner:       isOwner,
		Name:          row.Name,
```

with:

```go
func FromGetUserByEmailRowToAuthUserModel(row sqlc.GetUserByEmailRow) AuthUserModel {
	return AuthUserModel{
		ID:            row.ID,
		IsSuperuser:   row.IsSuperuser,
		Name:          row.Name,
```

Replace:

```go
func FromGetUserByIDRowToAuthUserModel(row sqlc.GetUserByIDRow, isOwner, ownershipAckPending bool) AuthUserModel {
	return AuthUserModel{
		ID:                  row.ID,
		IsOwner:             isOwner,
		OwnershipAckPending: ownershipAckPending,
		Name:                row.Name,
```

with:

```go
func FromGetUserByIDRowToAuthUserModel(row sqlc.GetUserByIDRow) AuthUserModel {
	return AuthUserModel{
		ID:            row.ID,
		IsSuperuser:   row.IsSuperuser,
		Name:          row.Name,
```

- [ ] **Step 4: Simplify `service.go`**

Replace `Register`'s tail:

```go
	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	return FromDBUserToAuthUserModel(dbUser, (dbUser.ID == ownerID)), nil
}
```

with:

```go
	return FromDBUserToAuthUserModel(dbUser), nil
}
```

Replace `Login`'s ownership lookup and `Subject`/return:

```go
	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	isOwner := user.ID == ownerID
	subj := genericauth.Subject{
		ID:      user.ID.String(),
		Type:    SubjectType,
		IsOwner: isOwner,
	}

	accessToken, err := s.a.GenerateAccessToken(subj)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}
	refreshToken, err := s.a.GenerateRefreshToken(ctx, user.ID.String(), SubjectType)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}

	return FromGetUserByEmailRowToAuthUserModel(user, isOwner), accessToken, refreshToken, nil
}
```

with:

```go
	subj := genericauth.Subject{
		ID:          user.ID.String(),
		Type:        SubjectType,
		IsSuperuser: user.IsSuperuser,
	}

	accessToken, err := s.a.GenerateAccessToken(subj)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}
	refreshToken, err := s.a.GenerateRefreshToken(ctx, user.ID.String(), SubjectType)
	if err != nil {
		return AuthUserModel{}, "", "", err
	}

	return FromGetUserByEmailRowToAuthUserModel(user), accessToken, refreshToken, nil
}
```

Replace `GetAuthUser` and delete `ownershipAckPending` entirely:

```go
func (s *UserAuthService) GetAuthUser(
	ctx context.Context,
	id uuid.UUID,
) (AuthUserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return AuthUserModel{}, myerrors.ErrUserNotFound
	}

	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	isOwner := dbUser.ID == ownerID
	return FromGetUserByIDRowToAuthUserModel(dbUser, isOwner, s.ownershipAckPending(ctx, isOwner)), nil
}

// ownershipAckPending is only meaningful for the current owner: true until
// they've hit /auth/me once with is_owner=true and the frontend acknowledges it.
func (s *UserAuthService) ownershipAckPending(ctx context.Context, isOwner bool) bool {
	if !isOwner {
		return false
	}
	notifiedAt, err := s.q.GetOwnerNotifiedAt(ctx)
	if err != nil {
		return false
	}
	return notifiedAt == nil
}
```

with:

```go
func (s *UserAuthService) GetAuthUser(
	ctx context.Context,
	id uuid.UUID,
) (AuthUserModel, error) {
	dbUser, err := s.q.GetUserByID(ctx, id)
	if err != nil {
		return AuthUserModel{}, myerrors.ErrUserNotFound
	}

	return FromGetUserByIDRowToAuthUserModel(dbUser), nil
}
```

Also update the doc comment on `Register` (references `OWNER_EMAIL`/`OWNER_PASSWORD`):

```go
// Register creates a user directly from an email/password pair with no
// invite token. There is no HTTP route for it — the only caller is
// system.SystemService.InitializeSystem, which uses it once at boot to
// create the initial superuser from SUPERUSER_EMAIL/SUPERUSER_PASSWORD.
// Public self-registration is out of scope for this app.
```

- [ ] **Step 5: Simplify `store.go`**

Replace `ResolveSubject`'s tail:

```go
	user, err := s.q.GetUserByID(ctx, uid)
	if err != nil {
		return genericauth.Subject{}, err
	}
	ownerID, _ := s.q.GetSystemOwnerID(ctx)
	return genericauth.Subject{
		ID:      user.ID.String(),
		Type:    SubjectType,
		IsOwner: user.ID == ownerID,
	}, nil
}
```

with:

```go
	user, err := s.q.GetUserByID(ctx, uid)
	if err != nil {
		return genericauth.Subject{}, err
	}
	return genericauth.Subject{
		ID:          user.ID.String(),
		Type:        SubjectType,
		IsSuperuser: user.IsSuperuser,
	}, nil
}
```

- [ ] **Step 6: Fix existing unit/handler tests referencing the old signatures**

```bash
grep -rln "IsOwner\|FromDBUserToAuthUserModel\|FromGetUserByEmailRowToAuthUserModel\|FromGetUserByIDRowToAuthUserModel\|OwnershipAckPending" api/internal/user/auth
```

Update each hit to the new field name / dropped parameters, mirroring the changes above.

- [ ] **Step 7: Compile-check**

```bash
cd api && go build ./internal/user/... ./internal/user/auth/... ./internal/system/...
```

Expected: no output.

- [ ] **Step 8: Commit**

```bash
git add api/internal/user/auth/
git commit -m "feat(user/auth): rename IsOwner to IsSuperuser, drop ownership-ack-pending"
```

---

### Task 8: `internal/server/routes.go` — wiring

**Files:**
- Modify: `api/internal/server/routes.go`

**Interfaces:**
- Consumes: `system.NewSystemService(q, a, cfg)` (Task 5), `UserHandler.PromoteUser`/`DemoteUser` (Task 6), `userauth.FromGetUserByIDRowToAuthUserModel(row)` (Task 7).

- [ ] **Step 1: Simplify the `systemService` construction**

Replace:

```go
	systemService := system.NewSystemService(s.pool, s.queries, userAuthService, eventService, s.cfg)
```

with:

```go
	systemService := system.NewSystemService(s.queries, userAuthService, s.cfg)
```

- [ ] **Step 2: Remove the dangling `systemHandler`**

Find and delete this line entirely (its only two consumers, `TransferOwnership`/`AcknowledgeOwnership`, no longer exist after Task 5):

```go
	systemHandler := system.NewSystemHandler(systemService)
```

- [ ] **Step 3: Replace the System routes with the new user routes**

Replace:

```go
	// System Root Configurations
	handle("PATCH  "+api+"/system/transfer-ownership", staffOnly(systemHandler.TransferOwnership))
	handle("POST   "+api+"/system/acknowledge-ownership", staffOnly(systemHandler.AcknowledgeOwnership))
```

with (moved next to the other `/users` routes, right after `DELETE "+api+"/users/{id}"`):

```go
	handle("PATCH  "+api+"/users/{id}/promote", staffOnly(userHandler.PromoteUser))
	handle("PATCH  "+api+"/users/{id}/demote", staffOnly(userHandler.DemoteUser))
```

Move these two lines up to sit directly after the existing:

```go
	handle("DELETE "+api+"/users/{id}", staffOnly(userHandler.DeleteUser))
```

so the "User Management Operations" comment block covers all six user routes together, and the old "System Root Configurations" comment/section is gone entirely.

- [ ] **Step 4: Simplify `handleSessionMe`**

Replace:

```go
	dbUser, err := s.queries.GetUserByID(r.Context(), uid)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, errors.New("user profile not found"))
		return
	}

	// is_owner is recomputed from the DB rather than trusted from the JWT
	// claim: ownership can change (system.TransferOwnership) faster than an
	// already-issued access token expires, and every actual authorization
	// check already re-derives ownership per request — /auth/me shouldn't
	// be the one place that reports a stale answer.
	ownerID, _ := s.queries.GetSystemOwnerID(r.Context())
	isOwner := dbUser.ID == ownerID

	// ownership_ack_pending: true until the new owner's session has hit this
	// endpoint at least once with is_owner=true and the frontend has called
	// /system/acknowledge-ownership — this is what lets the "you're now the
	// owner" toast survive a logout and a next-day login, since the SSE
	// broadcast at transfer time is live-only and misses anyone offline.
	ackPending := false
	if isOwner {
		notifiedAt, err := s.queries.GetOwnerNotifiedAt(r.Context())
		ackPending = err == nil && notifiedAt == nil
	}

	helpers.WriteJSON(
		w,
		http.StatusOK,
		userauth.ToAuthUserResponse(
			userauth.FromGetUserByIDRowToAuthUserModel(dbUser, isOwner, ackPending),
		),
	)
}
```

with:

```go
	dbUser, err := s.queries.GetUserByID(r.Context(), uid)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, errors.New("user profile not found"))
		return
	}

	// is_superuser comes straight off the row: it's a plain column now, not
	// a singleton looked up separately, so there's no staleness risk to
	// reason about here the way the old owner_id join had.
	helpers.WriteJSON(
		w,
		http.StatusOK,
		userauth.ToAuthUserResponse(
			userauth.FromGetUserByIDRowToAuthUserModel(dbUser),
		),
	)
}
```

- [ ] **Step 5: Build and vet**

```bash
cd api && go build ./... && go vet ./...
```

Expected: no output.

- [ ] **Step 6: Commit**

```bash
git add api/internal/server/routes.go
git commit -m "feat(server): wire promote/demote routes, drop transfer-ownership wiring"
```

---

### Task 9: Integration tests — promote/demote/peer-protection

**Files:**
- Modify: `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: `PATCH /users/{id}/promote`, `PATCH /users/{id}/demote` (Task 8), existing `loginOwner`/`createStaffUser`/`doJSON`/`mustField` test helpers (unchanged).

- [ ] **Step 1: Rename the config field in `newTestEnv`**

Replace:

```go
		OwnerEmail:             ownerEmail,
		OwnerPassword:          ownerPassword,
```

with:

```go
		SuperuserEmail:         ownerEmail,
		SuperuserPassword:      ownerPassword,
```

(The local constants `ownerEmail`/`ownerPassword` and helper `loginOwner` keep their names — see Global Constraints.)

- [ ] **Step 2: Rename the `IsOwner` field in `TestAuth_OwnerLoginAndMe`**

Replace:

```go
	me := mustField[struct {
		Email   string `json:"email"`
		IsOwner bool   `json:"is_owner"`
	}](t, body.Data)
	if me.Email != ownerEmail || !me.IsOwner {
```

with:

```go
	me := mustField[struct {
		Email       string `json:"email"`
		IsSuperuser bool   `json:"is_superuser"`
	}](t, body.Data)
	if me.Email != ownerEmail || !me.IsSuperuser {
```

- [ ] **Step 3: Replace the two ownership-transfer tests with promote/demote tests**

Replace (the whole `// --- System ---` section, `TestSystem_TransferOwnership`):

```go
// --- System ---

func TestSystem_TransferOwnership(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	_, newOwnerID := e.createStaffUser(t, owner, "future-owner@test.local", "future-owner-pw-123")

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/system/transfer-ownership", map[string]string{"to_id": newOwnerID})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("transfer ownership failed: %d %s", resp.StatusCode, body.Error)
	}

	// Old owner is no longer owner.
	resp, body = e.doJSON(t, owner, http.MethodGet, "/auth/me", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("me failed: %d", resp.StatusCode)
	}
	me := mustField[struct {
		IsOwner bool `json:"is_owner"`
	}](t, body.Data)
	if me.IsOwner {
		t.Fatal("expected the old owner to no longer be owner after transfer")
	}
}
```

with:

```go
// --- Users: promote/demote ---

func TestUsers_PromoteAndDemote(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staff, staffID := e.createStaffUser(t, owner, "future-superuser@test.local", "future-superuser-pw-123")

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("promote failed: %d %s", resp.StatusCode, body.Error)
	}
	promoted := mustField[struct {
		IsSuperuser bool `json:"is_superuser"`
	}](t, body.Data)
	if !promoted.IsSuperuser {
		t.Fatal("expected promoted user to be a superuser")
	}

	// The newly promoted superuser can step back down on their own.
	resp, body = e.doJSON(t, staff, http.MethodPatch, "/users/"+staffID+"/demote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("self-demote failed: %d %s", resp.StatusCode, body.Error)
	}
	demoted := mustField[struct {
		IsSuperuser bool `json:"is_superuser"`
	}](t, body.Data)
	if demoted.IsSuperuser {
		t.Fatal("expected demoted user to no longer be a superuser")
	}
}

func TestSecurity_PeerCannotDemoteOrDeleteSuperuser(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	_, staffID := e.createStaffUser(t, owner, "peer-target@test.local", "peer-target-pw-123")

	resp, body := e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/promote", nil)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("promote failed: %d %s", resp.StatusCode, body.Error)
	}

	// owner and staffID are now both superusers — a peer superuser can't
	// demote or delete another superuser, only that superuser can step
	// themselves down.
	resp, _ = e.doJSON(t, owner, http.MethodPatch, "/users/"+staffID+"/demote", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a peer demoting another superuser, got %d", resp.StatusCode)
	}

	resp, _ = e.doJSON(t, owner, http.MethodDelete, "/users/"+staffID, nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a peer deleting another superuser, got %d", resp.StatusCode)
	}
}
```

- [ ] **Step 4: Replace the spoofing test**

Replace:

```go
func TestSecurity_TransferOwnershipCannotBeSpoofed(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staff, staffID := e.createStaffUser(t, owner, "spoofer@test.local", "spoofer-password-123")

	// Before the fix, a non-owner could send from_id=<owner id> in the body
	// to seize ownership. The field no longer exists; the actor is derived
	// from the session, so a non-owner attempting to transfer to themself
	// must be rejected regardless of what they claim.
	resp, _ := e.doJSON(t, staff, http.MethodPatch, "/system/transfer-ownership", map[string]string{"to_id": staffID})
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a non-owner attempting ownership transfer, got %d", resp.StatusCode)
	}
}
```

with:

```go
func TestSecurity_NonSuperuserCannotPromote(t *testing.T) {
	e := newTestEnv(t)
	owner := e.loginOwner(t)

	staffA, _ := e.createStaffUser(t, owner, "staffa@test.local", "staffa-password-123")
	_, staffBID := e.createStaffUser(t, owner, "staffb@test.local", "staffb-password-123")

	resp, _ := e.doJSON(t, staffA, http.MethodPatch, "/users/"+staffBID+"/promote", nil)
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for a non-superuser attempting to promote another user, got %d", resp.StatusCode)
	}
}
```

- [ ] **Step 5: Leave `TestUsers_CannotDeleteOwner` as-is**

No code change needed — the bootstrap owner is still the sole superuser in a fresh `newTestEnv`, so self-delete still returns 400, just via `ErrLastSuperuser` instead of `ErrCannotDeleteOwner` internally. Optionally rename the test to `TestUsers_CannotSelfDeleteLastSuperuser` for clarity, but this is cosmetic — skip it if short on time.

- [ ] **Step 6: Compile-check the integration build tag**

```bash
cd api && go vet -tags integration ./...
```

Expected: no output.

- [ ] **Step 7: Run for real** (needs Postgres — see Global Constraints)

```bash
podman start postgres || podman compose up -d
cd api && go test -tags integration ./internal/server/... -run 'TestUsers_PromoteAndDemote|TestSecurity_PeerCannotDemoteOrDeleteSuperuser|TestSecurity_NonSuperuserCannotPromote|TestUsers_CannotDeleteOwner|TestAuth_OwnerLoginAndMe' -v
podman stop postgres
```

Expected: all listed tests `PASS`.

- [ ] **Step 8: Commit**

```bash
git add api/internal/server/integration_test.go
git commit -m "test: replace transfer-ownership tests with promote/demote/peer-protection"
```

---

### Task 10: Frontend types + auth context rename

**Files:**
- Modify: `admin/src/features/users/types/users.ts`
- Modify: `admin/src/features/auth/context/AuthContext.ts`
- Modify: `admin/src/features/auth/context/AuthProvider.tsx`

**Interfaces:**
- Produces: `UserResponse.is_superuser`, `AuthUserResponse.is_superuser` (no `ownership_ack_pending`), `AuthContextType.userIsSuperuser` — consumed by every remaining frontend task.

- [ ] **Step 1: Rename in `types/users.ts`**

Replace:

```ts
export interface UserResponse {
  id: string;
  is_owner: boolean;
  name?: string | null;
```

with:

```ts
export interface UserResponse {
  id: string;
  is_superuser: boolean;
  name?: string | null;
```

Replace:

```ts
export interface AuthUserResponse {
  id: string;
  is_owner: boolean;
  ownership_ack_pending: boolean;
  name?: string | null;
```

with:

```ts
export interface AuthUserResponse {
  id: string;
  is_superuser: boolean;
  name?: string | null;
```

- [ ] **Step 2: Rename in `AuthContext.ts`**

Replace every `userIsOwner` occurrence with `userIsSuperuser` (interface field, default value in `createContext`).

- [ ] **Step 3: Rename in `AuthProvider.tsx`**

Replace:

```ts
    const [userIsOwner, setUserIsOwner] = useState<boolean>(() => {
        const cached = getCachedUser();
        return cached?.is_owner ?? false;
    });
```

with:

```ts
    const [userIsSuperuser, setUserIsSuperuser] = useState<boolean>(() => {
        const cached = getCachedUser();
        return cached?.is_superuser ?? false;
    });
```

Replace:

```ts
        setUserState(newUser);
        setUserIsOwner(newUser?.is_owner ?? false);
```

with:

```ts
        setUserState(newUser);
        setUserIsSuperuser(newUser?.is_superuser ?? false);
```

Replace the context provider's `userIsOwner,` prop with `userIsSuperuser,`.

- [ ] **Step 4: Find every remaining consumer** (fixed in later tasks, listed here so nothing is missed)

```bash
grep -rln "userIsOwner\|is_owner\|ownership_ack_pending" admin/src
```

Expected hits after this task: `Sidebar.tsx`, `UsersTable.tsx`, `ProfilePage.tsx`, `OwnershipTransferNotifier.tsx` — all fixed/removed in Tasks 11-13.

- [ ] **Step 5: Commit**

```bash
git add admin/src/features/users/types/users.ts admin/src/features/auth/context/AuthContext.ts admin/src/features/auth/context/AuthProvider.tsx
git commit -m "feat(admin): rename is_owner to is_superuser, drop ownership_ack_pending"
```

---

### Task 11: `admin/src/features/users/api/users.ts` — promote/demote calls

**Files:**
- Modify: `admin/src/features/users/api/users.ts`

**Interfaces:**
- Produces: `promoteUser(id: string): Promise<UserResponse>`, `demoteUser(id: string): Promise<UserResponse>` — consumed by Task 12 (`UsersTable`) and Task 13 (`ProfilePage`).

- [ ] **Step 1: Add the two functions**

Add after `deleteUser`:

```ts
export async function promoteUser(id: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}/${id}/promote`, "PATCH");
}

export async function demoteUser(id: string): Promise<UserResponse> {
  return fetchWithRefresh<UserResponse>(`${ENDPOINT}/${id}/demote`, "PATCH");
}
```

- [ ] **Step 2: Wire into `UsersContext`/`UsersProvider`**

`admin/src/features/users/context/UsersContext.ts` currently declares:

```ts
interface UsersContextType {
  // Users State
  users: UserResponse[];
  usersCount: number;

  // Global Domain State
  isLoading: boolean;
  error: Error | string | null;

  // User Mutations
  create: (data: CreateUserRequest) => Promise<UserResponse>;
  update: (id: string, data: UpdateUserRequest) => Promise<UserResponse>;
  remove: (id: string) => Promise<void>;
  refetch: () => Promise<void>;
}

export const UsersContext = createContext<UsersContextType>({
  users: [],
  usersCount: 0,
  isLoading: true,
  error: null,

  // Placeholder stubs for mutations
  create: async () => { throw new Error("UsersProvider not mounted"); },
  update: async () => { throw new Error("UsersProvider not mounted"); },
  remove: async () => {},
  refetch: async () => {},
});
```

Add `promote`/`demote` to both the interface and the default-context stubs:

```ts
  // User Mutations
  create: (data: CreateUserRequest) => Promise<UserResponse>;
  update: (id: string, data: UpdateUserRequest) => Promise<UserResponse>;
  remove: (id: string) => Promise<void>;
  promote: (id: string) => Promise<UserResponse>;
  demote: (id: string) => Promise<UserResponse>;
  refetch: () => Promise<void>;
}

export const UsersContext = createContext<UsersContextType>({
  users: [],
  usersCount: 0,
  isLoading: true,
  error: null,

  // Placeholder stubs for mutations
  create: async () => { throw new Error("UsersProvider not mounted"); },
  update: async () => { throw new Error("UsersProvider not mounted"); },
  remove: async () => {},
  promote: async () => { throw new Error("UsersProvider not mounted"); },
  demote: async () => { throw new Error("UsersProvider not mounted"); },
  refetch: async () => {},
});
```

In `UsersProvider.tsx`, the existing `update` mutation is:

```ts
  const update = async (id: string, data: UpdateUserRequest) => {
    const updated = await UsersRepository.updateUser(id, data);
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    return updated;
  };
```

Add, following the same shape (calling `promoteUser`/`demoteUser` from Step 1 directly — `UsersRepository` wraps IndexedDB cache sync for reads, not writes, so mutations elsewhere in this file call the API module directly; confirm against `create`/`remove`'s bodies and match whichever they do):

```ts
  const promote = async (id: string) => {
    const updated = await promoteUser(id);
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    return updated;
  };

  const demote = async (id: string) => {
    const updated = await demoteUser(id);
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    return updated;
  };
```

Add `promoteUser, demoteUser` to the `@/features/users` import at the top of `UsersProvider.tsx`, and add `promote, demote,` to the context value object passed to `<UsersContext.Provider value={{ ... }}>`.

- [ ] **Step 3: Typecheck**

```bash
cd admin && npx tsc --noEmit
```

Expected: errors only in files not yet touched (`Sidebar.tsx`, `UsersTable.tsx`, `ProfilePage.tsx`, `OwnershipTransferNotifier.tsx`) — none in `features/users/`.

- [ ] **Step 4: Commit**

```bash
git add admin/src/features/users/api/users.ts admin/src/features/users/context/
git commit -m "feat(admin): add promoteUser/demoteUser API calls and context wiring"
```

---

### Task 12: `TopBar` → `Header`, Sidebar badge removal, MobileNav avatar

**Files:**
- Modify: `admin/src/components/layout/TopBar.tsx` → rename to `admin/src/components/layout/Header.tsx`
- Modify: `admin/src/components/layout/Sidebar.tsx`
- Modify: `admin/src/components/layout/MobileNav.tsx`
- Modify: `admin/src/components/layout/index.ts`
- Modify: `admin/src/App.tsx`
- Modify: i18n handled in Task 14 (this task references `sidebar.ownerBadge`'s replacement key, defined there — use `header.superuserTooltip` as the key name here, Task 14 must define it under exactly that name in all three locales).

**Interfaces:**
- Consumes: `useAuth().userIsSuperuser` (Task 10), `useImageURL` (existing, `@/features/images`), `Tooltip` (existing, `@/components/ui`).

- [ ] **Step 1: Remove the crown badge from `Sidebar.tsx`**

Remove the `LuCrown` import (`import { LuCrown } from "react-icons/lu";`) and revert the avatar block to its pre-badge form. Replace:

```tsx
                            {/* Avatar circle */}
                            <Box position="relative" flexShrink={0}>
                                <Flex
                                    align="center"
                                    justify="center"
                                    w={8}
                                    h={8}
                                    borderRadius="full"
                                    bg={{ _light: "green.100", _dark: "green.800" }}
                                    color={{ _light: "green.700", _dark: "green.300" }}
                                    fontWeight="700"
                                    fontSize="xs"
                                    letterSpacing="0.05em"
                                    overflow="hidden"
                                >
                                    {avatarUrl ? (
                                        <Image
                                            src={avatarUrl}
                                            alt={user?.name ?? user?.email ?? "Avatar"}
                                            w="full"
                                            h="full"
                                            objectFit="cover"
                                            borderRadius="full"
                                        />
                                    ) : user?.name ? (
                                        user.name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
                                    ) : (
                                        <MdOutlineAccountCircle size={18} />
                                    )}
                                </Flex>
                                {userIsOwner && (
                                    <Flex
                                        align="center"
                                        justify="center"
                                        position="absolute"
                                        bottom="-2px"
                                        right="-2px"
                                        w="14px"
                                        h="14px"
                                        borderRadius="full"
                                        bg={{ _light: "yellow.400", _dark: "yellow.500" }}
                                        color={{ _light: "yellow.900", _dark: "yellow.950" }}
                                        border="1.5px solid"
                                        borderColor="surface"
                                        title={t('sidebar.ownerBadge')}
                                        aria-label={t('sidebar.ownerBadge')}
                                    >
                                        <LuCrown size={9} />
                                    </Flex>
                                )}
                            </Box>
```

with:

```tsx
                            {/* Avatar circle */}
                            <Flex
                                align="center"
                                justify="center"
                                w={8}
                                h={8}
                                borderRadius="full"
                                bg={{ _light: "green.100", _dark: "green.800" }}
                                color={{ _light: "green.700", _dark: "green.300" }}
                                flexShrink={0}
                                fontWeight="700"
                                fontSize="xs"
                                letterSpacing="0.05em"
                                overflow="hidden"
                            >
                                {avatarUrl ? (
                                    <Image
                                        src={avatarUrl}
                                        alt={user?.name ?? user?.email ?? "Avatar"}
                                        w="full"
                                        h="full"
                                        objectFit="cover"
                                        borderRadius="full"
                                    />
                                ) : user?.name ? (
                                    user.name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
                                ) : (
                                    <MdOutlineAccountCircle size={18} />
                                )}
                            </Flex>
```

Also change `const { user, userIsOwner, setUser } = useAuth();` to `const { user, setUser } = useAuth();` — `userIsSuperuser` is no longer read in this file.

- [ ] **Step 2: Rename `TopBar.tsx` to `Header.tsx` and add the chip**

```bash
git mv admin/src/components/layout/TopBar.tsx admin/src/components/layout/Header.tsx
```

In the new `Header.tsx`, add imports:

```tsx
import { Flex, Heading, Text, HStack, Button, Menu, Portal } from "@chakra-ui/react";
import { FaGlobe, FaCheck } from "react-icons/fa6";
import { LuCrown } from "react-icons/lu";
import { ColorModeButton, Tooltip } from "@/components/ui";
import { useAuth } from "@/features/auth";
import { useLanguage, type Language } from "@/i18n";
```

(this replaces the existing `import { ColorModeButton } from "@/components/ui";` line — add `Tooltip` to it — and adds the two new imports above it.)

Rename the exported function and add the chip. Replace:

```tsx
export function TopBar() {
    const { t } = useLanguage();

    return (
        <Flex
            as="header"
            flexShrink={0}
            w="full"
            h="52px"
            align="center"
            justify="space-between"
            px={{ base: 4, md: 6 }}
            bg="surface"
            borderBottom="1px solid"
            borderColor="border"
            zIndex="docked"
        >
            <HStack gap={{ base: 1, sm: 2 }} align="center" minW={0} flex="1 1 auto" overflow="hidden">
                <Heading size={{ base: "sm", md: "md" }} color={{ _light: "pasture.800", _dark: "pasture.300" }} lineHeight="shorter" truncate>
                    {__APP_NAME__}
                </Heading>
                <Text
                    fontSize="2xs"
                    color={{ _light: "pasture.600", _dark: "pasture.300" }}
                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                    border="1px solid"
                    borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}
                    borderRadius="full"
                    px={2}
                    py="1px"
                    lineHeight="taller"
                    flexShrink={0}
                >
                    v{__APP_VERSION__}
                </Text>
            </HStack>

            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0}>
                <ColorModeButton size="sm" variant="ghost" color="muted" aria-label={t('topbar.themeLabel')} />
                <LanguageSwitcher />
            </HStack>
        </Flex>
    );
}
```

with:

```tsx
export function Header() {
    const { t } = useLanguage();
    const { userIsSuperuser } = useAuth();

    return (
        <Flex
            as="header"
            flexShrink={0}
            w="full"
            h="52px"
            align="center"
            justify="space-between"
            px={{ base: 4, md: 6 }}
            bg="surface"
            borderBottom="1px solid"
            borderColor="border"
            zIndex="docked"
        >
            <HStack gap={{ base: 1, sm: 2 }} align="center" minW={0} flex="1 1 auto" overflow="hidden">
                <Heading size={{ base: "sm", md: "md" }} color={{ _light: "pasture.800", _dark: "pasture.300" }} lineHeight="shorter" truncate>
                    {__APP_NAME__}
                </Heading>
                <Text
                    fontSize="2xs"
                    color={{ _light: "pasture.600", _dark: "pasture.300" }}
                    bg={{ _light: "pasture.50", _dark: "pasture.900" }}
                    border="1px solid"
                    borderColor={{ _light: "pasture.100", _dark: "pasture.700" }}
                    borderRadius="full"
                    px={2}
                    py="1px"
                    lineHeight="taller"
                    flexShrink={0}
                >
                    v{__APP_VERSION__}
                </Text>
                {userIsSuperuser && (
                    <Tooltip content={t('header.superuserTooltip')}>
                        <Flex
                            align="center"
                            justify="center"
                            w="22px"
                            h="22px"
                            borderRadius="full"
                            bg={{ _light: "yellow.100", _dark: "yellow.900" }}
                            color={{ _light: "yellow.700", _dark: "yellow.400" }}
                            flexShrink={0}
                            cursor="default"
                            aria-label={t('header.superuserTooltip')}
                        >
                            <LuCrown size={12} />
                        </Flex>
                    </Tooltip>
                )}
            </HStack>

            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0}>
                <ColorModeButton size="sm" variant="ghost" color="muted" aria-label={t('topbar.themeLabel')} />
                <LanguageSwitcher />
            </HStack>
        </Flex>
    );
}
```

(the `topbar.themeLabel`/`topbar.languageLabel` i18n keys are unrelated to the rename and stay as-is — only the component name changed, not its i18n namespace, to keep this diff minimal.)

- [ ] **Step 3: Swap `MobileNav`'s profile-tab icon for the real avatar**

In `admin/src/components/layout/MobileNav.tsx`, add imports and read the current user:

```tsx
import { Flex, Box, Icon, Image } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/constants/navigation';
import { useAuth } from '@/features/auth';
import { useImageURL } from '@/features/images';

export function MobileNav() {
  const location = useLocation();
  const { user } = useAuth();
  const { url: avatarUrl } = useImageURL(user?.avatar_image_id);
```

Replace the icon-rendering block inside the `.map`:

```tsx
                <Icon
                as={item.icon}
                boxSize="24px"
                color={isActive ? { _light: 'pasture.600', _dark: 'pasture.400' } : 'muted'}
                transition="all 0.2s"
                transform={isActive ? 'scale(1.15)' : 'scale(1)'}
                />
```

with:

```tsx
                {item.path === '/profile' && avatarUrl ? (
                    <Box
                        boxSize="24px"
                        borderRadius="full"
                        overflow="hidden"
                        border="2px solid"
                        borderColor={isActive ? { _light: 'pasture.600', _dark: 'pasture.400' } : 'transparent'}
                        transition="all 0.2s"
                        transform={isActive ? 'scale(1.15)' : 'scale(1)'}
                    >
                        <Image src={avatarUrl} alt={user?.name ?? user?.email ?? 'Avatar'} w="full" h="full" objectFit="cover" />
                    </Box>
                ) : (
                    <Icon
                    as={item.icon}
                    boxSize="24px"
                    color={isActive ? { _light: 'pasture.600', _dark: 'pasture.400' } : 'muted'}
                    transition="all 0.2s"
                    transform={isActive ? 'scale(1.15)' : 'scale(1)'}
                    />
                )}
```

- [ ] **Step 4: Update the barrel and `App.tsx`**

In `admin/src/components/layout/index.ts`, replace `export * from "./TopBar";` with `export * from "./Header";`.

In `admin/src/App.tsx`, replace `import { Sidebar, MobileNav, TopBar } from '@/components/layout';` with `import { Sidebar, MobileNav, Header } from '@/components/layout';`, and replace `<TopBar />` with `<Header />`.

- [ ] **Step 5: Typecheck**

```bash
cd admin && npx tsc --noEmit
```

Expected: errors only in `UsersTable.tsx`, `ProfilePage.tsx`, `OwnershipTransferNotifier.tsx` — none in `components/layout/` or `App.tsx`. (The `header.superuserTooltip` key doesn't exist yet — Task 14 adds it; TS won't catch that since `t()` accepts any string, so this specific gap is silent until Task 14, not a compile error.)

- [ ] **Step 6: Commit**

```bash
git add admin/src/components/layout/ admin/src/App.tsx
git commit -m "feat(admin): move superuser indicator to Header, avatar in MobileNav profile tab"
```

---

### Task 13: `UsersTable` — rename, promote button, peer-protected delete

**Files:**
- Modify: `admin/src/features/users/components/UsersTable.tsx`

**Interfaces:**
- Consumes: `useAuth().userIsSuperuser` (Task 10), `useUsers().promote`/`.demote` (Task 11), `UserResponse.is_superuser` (Task 10).

- [ ] **Step 1: Rename `userIsOwner` → `userIsSuperuser`, `user.is_owner` → `user.is_superuser`, `users.ownerLabel` → `users.superuserLabel`**

Replace `const { user: me, userIsOwner } = useAuth();` with `const { user: me, userIsSuperuser } = useAuth();`.

Replace every `userIsOwner` in the JSX (invite button gate, delete button gate) with `userIsSuperuser`.

Replace:

```tsx
                                                    {user.is_owner && (
                                                        <Box
                                                            color={{ _light: "yellow.600", _dark: "yellow.400" }}
                                                            flexShrink={0}
                                                            title={t('users.ownerLabel')}
                                                            aria-label={t('users.ownerLabel')}
                                                        >
                                                            <LuCrown size={13} />
                                                        </Box>
                                                    )}
```

with:

```tsx
                                                    {user.is_superuser && (
                                                        <Box
                                                            color={{ _light: "yellow.600", _dark: "yellow.400" }}
                                                            flexShrink={0}
                                                            title={t('users.superuserLabel')}
                                                            aria-label={t('users.superuserLabel')}
                                                        >
                                                            <LuCrown size={13} />
                                                        </Box>
                                                    )}
```

- [ ] **Step 2: Add promote handler + peer-protect the delete button**

Add `promote` to the destructured hook call:

```tsx
    const { users, isLoading, error, create, remove, promote, refetch } = useUsers();
```

(exact name depends on what Task 11 named the context method — match it.)

Add a handler near `handleDeleteClick`:

```tsx
    const handlePromote = async (user: UserResponse) => {
        try {
            await promote(user.id);
            toaster.create({
                title: t('users.promotedToast'),
                description: t('users.promotedDescription', { name: user.name ?? user.email }),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch {
            toaster.create({
                title: t('users.promoteErrorToast'),
                description: t('users.promoteErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        }
    };
```

Replace the row's action `HStack` (delete button block) so a superuser row gets a promote button for non-superusers, and the delete button is hidden for any `is_superuser` target:

```tsx
                                            {userIsSuperuser && !isMe(user) && !user.is_superuser && (
                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    borderRadius="md"
                                                    px={2}
                                                    fontWeight="500"
                                                    color="muted"
                                                    _hover={{ color: { _light: "pasture.600", _dark: "pasture.400" }, bg: { _light: "pasture.50", _dark: "pasture.900" } }}
                                                    onClick={() => handlePromote(user)}
                                                >
                                                    {t('users.promoteButton')}
                                                </Button>
                                            )}
                                            {userIsSuperuser && !isMe(user) && !user.is_superuser && (
                                                <Button
                                                    size="xs"
                                                    variant="ghost"
                                                    borderRadius="md"
                                                    px={2}
                                                    fontWeight="500"
                                                    color={deletingId === user.id ? "white" : "muted"}
                                                    bg={deletingId === user.id ? "red.500" : "transparent"}
                                                    _hover={{
                                                        color: deletingId === user.id ? "white" : { _light: "red.500", _dark: "red.400" },
                                                        bg: deletingId === user.id ? "red.600" : { _light: "red.50", _dark: "red.900" },
                                                    }}
                                                    onClick={() => handleDeleteClick(user.id)}
                                                    onBlur={() => setDeletingId(null)}
                                                >
                                                    {deletingId === user.id ? t('users.confirmButton') : <LuTrash2 />}
                                                </Button>
                                            )}
```

(this replaces the old single `{userIsOwner && !isMe(user) && (...)}` delete-button block — note both new conditions add `&& !user.is_superuser`, which is the peer-protection: a superuser target shows neither button from this table, matching the "self only" demote/delete rule from a peer's view.)

- [ ] **Step 3: Typecheck**

```bash
cd admin && npx tsc --noEmit
```

Expected: errors only in `ProfilePage.tsx`, `OwnershipTransferNotifier.tsx`.

- [ ] **Step 4: Commit**

```bash
git add admin/src/features/users/components/UsersTable.tsx
git commit -m "feat(admin): add promote action, peer-protect delete in UsersTable"
```

---

### Task 14: `ProfilePage` self-demote, delete `TransferOwnershipDialog`/`OwnershipTransferNotifier`/`features/system`, add `PromotionNotifier`

**Files:**
- Modify: `admin/src/features/auth/components/ProfilePage.tsx`
- Delete: `admin/src/features/system/` (entire directory), `admin/src/features/auth/components/OwnershipTransferNotifier.tsx`
- Create: `admin/src/features/auth/components/PromotionNotifier.tsx`
- Modify: `admin/src/features/auth/components/index.ts`
- Modify: `admin/src/App.tsx`

**Interfaces:**
- Consumes: `useUsers().demote` (Task 11), `useEvents()` (existing), `useAuth().userIsSuperuser`/`.user`/`.setUser` (Task 10).

- [ ] **Step 1: Delete the obsolete system feature and notifier**

```bash
git rm -r admin/src/features/system
git rm admin/src/features/auth/components/OwnershipTransferNotifier.tsx
```

- [ ] **Step 2: Rewrite the ownership section of `ProfilePage.tsx`**

Remove the `TransferOwnershipRequest`/`useSystem`/`TransferOwnershipDialog` import:

```tsx
import {
  type TransferOwnershipRequest,
  useSystem,
  TransferOwnershipDialog
} from "@/features/system";
```

Remove `TbArrowsTransferUp` from the `react-icons/tb` import (drop that whole import line if nothing else from `react-icons/tb` is used elsewhere in the file — check first).

Replace `const { transfer: transferOwnership } = useSystem();` and `const [transferOwnershipDialogOpen, setTransferOwnershipDialogOpen] = useState(false);` with:

```tsx
    const { demote } = useUsers();
    const [demoteLoading, setDemoteLoading] = useState(false);
```

Replace `const { user, setUser, userIsOwner, refetchUser, handleLogout } = useAuth();` with `const { user, setUser, userIsSuperuser, refetchUser, handleLogout } = useAuth();`.

Replace `handleTransfer`:

```tsx
    const handleTransfer = async (data: TransferOwnershipRequest) => {
        await transferOwnership(data);
        refetchUser();
        toaster.create({
            title: t('profile.transferSuccessToast'),
            description: t('profile.transferSuccessDescription', { email: users.find(u => u.id === data.to_id)?.email ?? "" }),
            type: "success",
            duration: 3000,
            closable: true,
        });
    };
```

with:

```tsx
    const handleStepDown = async () => {
        setDemoteLoading(true);
        try {
            await demote(user!.id);
            refetchUser();
            toaster.create({
                title: t('profile.stepDownSuccessToast'),
                description: t('profile.stepDownSuccessDescription'),
                type: "success",
                duration: 3000,
                closable: true,
            });
        } catch (err) {
            const message = err instanceof Error ? err.message : "";
            toaster.create({
                title: t('profile.stepDownErrorToast'),
                description: message.includes("last") ? t('profile.stepDownLastSuperuserError') : t('profile.stepDownErrorDescription'),
                type: "error",
                duration: 4000,
                closable: true,
            });
        } finally {
            setDemoteLoading(false);
        }
    };
```

Replace the transfer-ownership button block:

```tsx
                        <Stack gap={2}>
                            {userIsOwner && (
                                <Button
                                    variant="ghost"
                                    color="text"
                                    border="1px solid"
                                    borderColor="border"
                                    bg="surface"
                                    _hover={{ bg: "border" }}
                                    onClick={() => setTransferOwnershipDialogOpen(true)}
                                    w="full"
                                    justifyContent="flex-start"
                                    gap={2}
                                    fontWeight="500"
                                    fontSize="sm"
                                >
                                    <TbArrowsTransferUp />
                                    {t('profile.transferOwnership')}
                                </Button>
                            )}
```

with:

```tsx
                        <Stack gap={2}>
                            {userIsSuperuser && (
                                <Button
                                    variant="ghost"
                                    color="text"
                                    border="1px solid"
                                    borderColor="border"
                                    bg="surface"
                                    _hover={{ bg: "border" }}
                                    onClick={handleStepDown}
                                    loading={demoteLoading}
                                    w="full"
                                    justifyContent="flex-start"
                                    gap={2}
                                    fontWeight="500"
                                    fontSize="sm"
                                >
                                    <FiShield />
                                    {t('profile.stepDownButton')}
                                </Button>
                            )}
```

(`FiShield` is already imported in this file for the privacy-policy link icon — reused here, no new icon import needed.)

Remove the `<TransferOwnershipDialog ... />` block from the JSX return (near `<DeleteAccountDialog .../>`):

```tsx
            <TransferOwnershipDialog
                open={transferOwnershipDialogOpen}
                onClose={() => setTransferOwnershipDialogOpen(false)}
                onSubmit={handleTransfer}
            />
```

- [ ] **Step 3: Create `PromotionNotifier.tsx`**

```tsx
import { useEffect, useRef } from "react";
import { toaster } from "@/components/ui";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth/context";
import { useLanguage } from "@/i18n";

// Renders nothing — watches for the live "users" SSE entity and fires a
// toast the moment the logged-in user's own is_superuser flips false→true
// while connected. Promotion is additive (nobody loses access when someone
// else is promoted), so unlike the old ownership-transfer notice there's no
// persisted ack-pending state: an offline promotion just surfaces as the
// crown badge/unlocked controls being there next time the page loads.
export function PromotionNotifier() {
    const { userIsSuperuser, refetchUser } = useAuth();
    const { lastEvent } = useEvents();
    const { t } = useLanguage();

    const hasMountedRef = useRef(false);
    const prevIsSuperuserRef = useRef(userIsSuperuser);

    useEffect(() => {
        if (lastEvent?.entity === "users") {
            void refetchUser();
        }
    }, [lastEvent, refetchUser]);

    useEffect(() => {
        if (!hasMountedRef.current) {
            hasMountedRef.current = true;
            prevIsSuperuserRef.current = userIsSuperuser;
            return;
        }

        if (!prevIsSuperuserRef.current && userIsSuperuser) {
            toaster.create({
                title: t('promotion.toastTitle'),
                description: t('promotion.toastDescription'),
                type: "info",
                duration: 6000,
                closable: true,
            });
        }
        prevIsSuperuserRef.current = userIsSuperuser;
    }, [userIsSuperuser, t]);

    return null;
}
```

- [ ] **Step 4: Update the auth barrel and `App.tsx`**

In `admin/src/features/auth/components/index.ts`, replace `export * from "./OwnershipTransferNotifier";` with `export * from "./PromotionNotifier";`.

In `admin/src/App.tsx`, replace the import `OwnershipTransferNotifier` with `PromotionNotifier`, and `<OwnershipTransferNotifier />` with `<PromotionNotifier />`.

- [ ] **Step 5: Typecheck**

```bash
cd admin && npx tsc --noEmit
```

Expected: no errors (this is the last frontend code file — only i18n keys remain missing, Task 15).

- [ ] **Step 6: Commit**

```bash
git add admin/src/features/auth/ admin/src/App.tsx
git rm -r admin/src/features/system
git commit -m "feat(admin): self-demote in ProfilePage, replace transfer flow with PromotionNotifier"
```

---

### Task 15: i18n — pt/en/es

**Files:**
- Modify: `admin/src/i18n/translations/pt.ts`, `admin/src/i18n/translations/en.ts`, `admin/src/i18n/translations/es.ts`

**Interfaces:**
- Produces every key referenced by Tasks 12-14: `sidebar.ownerBadge` removed; `header.superuserTooltip`; `users.superuserLabel`, `users.promoteButton`, `users.promotedToast`, `users.promotedDescription`, `users.promoteErrorToast`, `users.promoteErrorDescription`; `profile.stepDownButton`, `profile.stepDownSuccessToast`, `profile.stepDownSuccessDescription`, `profile.stepDownErrorToast`, `profile.stepDownErrorDescription`, `profile.stepDownLastSuperuserError`; `promotion.toastTitle`, `promotion.toastDescription`; `transferOwnershipDialog` section and `profile.transferOwnership`/`transferSuccessToast`/`transferSuccessDescription` removed.

Do all three locale files in the same commit — `en`/`es` type-check against `pt` via `satisfies typeof pt`, so they must land together or `tsc` fails.

- [ ] **Step 1: pt.ts — sidebar section**

Replace:

```ts
  sidebar: {
    sectionManagement: 'Gestão',
    collapseMenu: 'Recolher menu',
    expandMenu: 'Expandir menu',
    myProfile: 'Meu perfil',
    signOut: 'Sair da conta',
    ownerBadge: 'Você é o proprietário do aplicativo',
  },
```

with:

```ts
  sidebar: {
    sectionManagement: 'Gestão',
    collapseMenu: 'Recolher menu',
    expandMenu: 'Expandir menu',
    myProfile: 'Meu perfil',
    signOut: 'Sair da conta',
  },
```

Add a new `header` section right after `topbar` (near the top of the file):

```ts
  header: {
    superuserTooltip: 'Você é um superusuário — pode gerenciar outros usuários',
  },
```

- [ ] **Step 2: pt.ts — replace `transferOwnershipDialog` with nothing, `ownershipTransferred` with `promotion`**

Replace:

```ts
  transferOwnershipDialog: {
    title: 'Transferir propriedade do aplicativo',
    warningTitle: 'Esta ação é irreversível!',
    warningBody: 'Ao transferir a propriedade, você perderá o acesso de proprietário e não poderá desfazer esta operação.',
    newOwnerLabel: 'Novo proprietário',
    selectPlaceholder: 'Selecione um usuário...',
    helperText: 'Somente usuários registrados são listados.',
    confirmButton: 'Transferir',
  },
  ownershipTransferred: {
    toastTitle: 'Você agora é o proprietário',
    toastDescription: 'A propriedade do aplicativo foi transferida para você.',
  },
```

with:

```ts
  promotion: {
    toastTitle: 'Você agora é um superusuário',
    toastDescription: 'Você recebeu status de superusuário e agora pode gerenciar outros usuários.',
  },
```

- [ ] **Step 3: pt.ts — `users` section additions**

Replace:

```ts
    activeStatus: 'Ativo',
    pendingStatus: 'Pendente',
    ownerLabel: 'Proprietário',
```

with:

```ts
    activeStatus: 'Ativo',
    pendingStatus: 'Pendente',
    superuserLabel: 'Superusuário',
    promoteButton: 'Tornar superusuário',
    promotedToast: 'Usuário promovido',
    promotedDescription: '{{name}} agora é um superusuário.',
    promoteErrorToast: 'Erro ao promover usuário',
    promoteErrorDescription: 'Não foi possível promover o usuário. Tente novamente.',
```

- [ ] **Step 4: pt.ts — `profile` section**

These two keys live in two different spots inside the `profile` block (not adjacent to each other). Replace:

```ts
    transferSuccessToast: 'Transferência feita com sucesso',
    transferSuccessDescription: 'Propriedade transferida para {{email}}.',
```

with:

```ts
    stepDownSuccessToast: 'Você não é mais superusuário',
    stepDownSuccessDescription: 'Seu status de superusuário foi removido.',
```

Separately, replace:

```ts
    transferOwnership: 'Transferir propriedade',
```

with:

```ts
    stepDownButton: 'Deixar de ser superusuário',
    stepDownErrorToast: 'Erro ao deixar de ser superusuário',
    stepDownErrorDescription: 'Não foi possível remover seu status de superusuário. Tente novamente.',
    stepDownLastSuperuserError: 'Você é o único superusuário — promova outra pessoa antes de deixar o cargo.',
```

- [ ] **Step 5: Repeat Steps 1-4 for `en.ts`**

```ts
  sidebar: {
    sectionManagement: 'Management',
    collapseMenu: 'Collapse menu',
    expandMenu: 'Expand menu',
    myProfile: 'My profile',
    signOut: 'Sign out',
  },
```

```ts
  header: {
    superuserTooltip: 'You are a superuser — you can manage other users',
  },
```

```ts
  promotion: {
    toastTitle: 'You are now a superuser',
    toastDescription: 'You were granted superuser status and can now manage other users.',
  },
```

```ts
    activeStatus: 'Active',
    pendingStatus: 'Pending',
    superuserLabel: 'Superuser',
    promoteButton: 'Make superuser',
    promotedToast: 'User promoted',
    promotedDescription: '{{name}} is now a superuser.',
    promoteErrorToast: 'Error promoting user',
    promoteErrorDescription: 'Could not promote the user. Please try again.',
```

Replace (these two keys live in a different spot in the `profile` block than the three below):

```ts
    transferSuccessToast: 'Transfer completed successfully',
    transferSuccessDescription: 'Ownership transferred to {{email}}.',
```

with:

```ts
    stepDownSuccessToast: 'You are no longer a superuser',
    stepDownSuccessDescription: 'Your superuser status has been removed.',
```

Separately, replace:

```ts
    transferOwnership: 'Transfer ownership',
```

with:

```ts
    stepDownButton: 'Step down as superuser',
    stepDownErrorToast: 'Error stepping down',
    stepDownErrorDescription: 'Could not remove your superuser status. Please try again.',
    stepDownLastSuperuserError: 'You are the only superuser — promote someone else before stepping down.',
```

- [ ] **Step 6: Repeat Steps 1-4 for `es.ts`**

```ts
  sidebar: {
    sectionManagement: 'Gestión',
    collapseMenu: 'Contraer menú',
    expandMenu: 'Expandir menú',
    myProfile: 'Mi perfil',
    signOut: 'Cerrar sesión',
  },
```

```ts
  header: {
    superuserTooltip: 'Eres un superusuario — puedes gestionar otros usuarios',
  },
```

```ts
  promotion: {
    toastTitle: 'Ahora eres un superusuario',
    toastDescription: 'Se te otorgó el estado de superusuario y ahora puedes gestionar otros usuarios.',
  },
```

```ts
    activeStatus: 'Activo',
    pendingStatus: 'Pendiente',
    superuserLabel: 'Superusuario',
    promoteButton: 'Hacer superusuario',
    promotedToast: 'Usuario promovido',
    promotedDescription: '{{name}} ahora es superusuario.',
    promoteErrorToast: 'Error al promover usuario',
    promoteErrorDescription: 'No se pudo promover al usuario. Inténtalo de nuevo.',
```

Replace (these two keys live in a different spot in the `profile` block than the three below):

```ts
    transferSuccessToast: 'Transferencia realizada con éxito',
    transferSuccessDescription: 'Propiedad transferida a {{email}}.',
```

with:

```ts
    stepDownSuccessToast: 'Ya no eres superusuario',
    stepDownSuccessDescription: 'Tu estado de superusuario ha sido eliminado.',
```

Separately, replace:

```ts
    transferOwnership: 'Transferir propiedad',
```

with:

```ts
    stepDownButton: 'Dejar de ser superusuario',
    stepDownErrorToast: 'Error al dejar de ser superusuario',
    stepDownErrorDescription: 'No se pudo eliminar tu estado de superusuario. Inténtalo de nuevo.',
    stepDownLastSuperuserError: 'Eres el único superusuario — promueve a otra persona antes de dejar el cargo.',
```

- [ ] **Step 7: Typecheck and lint**

```bash
cd admin && npx tsc --noEmit && npm run lint
```

Expected: no errors.

- [ ] **Step 8: Run the frontend test suite**

```bash
cd admin && npm test -- --run
```

Expected: all existing test files pass — check `UsersTable.test.tsx` and `SignIn.test.tsx` in particular for any hardcoded `is_owner`/`userIsOwner` fixture data that needs the same rename (search first: `grep -rn "is_owner\|userIsOwner" admin/src/**/*.test.tsx`).

- [ ] **Step 9: Commit**

```bash
git add admin/src/i18n/translations/
git commit -m "feat(admin): i18n for superuser terminology (pt/en/es)"
```

---

### Task 16: Full verification + CLAUDE.md update

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Step 1: Full backend verification**

```bash
cd api && gofmt -l . && go vet ./... && go vet -tags integration ./... && go build ./... && go test ./...
```

Expected: `gofmt -l .` prints nothing, everything else passes with no failures.

- [ ] **Step 2: Full frontend verification**

```bash
cd admin && npx tsc --noEmit && npm run lint && npm test -- --run && npm run build
```

Expected: all pass, build succeeds.

- [ ] **Step 3: Manually sanity-check the running app**

```bash
cd api && ./run.sh
```

In another terminal, `cd admin && npm run dev`, sign in as the bootstrap superuser, confirm: the Header shows the crown chip with tooltip on hover, `UsersTable` shows avatars + a promote button on a plain user + no delete/promote controls on your own row, `ProfilePage` shows "step down" instead of "transfer ownership" and it's disabled/errors correctly if you're the only superuser. Stop both (`podman stop postgres` too) when done.

- [ ] **Step 4: Update CLAUDE.md**

Find the line (added in the `docs: fix stale claims in CLAUDE.md` commit from this same working session):

```
- `admin/` — admin React app (cultivars, partners + brands, users, ownership transfer).
```

Replace with:

```
- `admin/` — admin React app (cultivars, partners + brands, users, superuser roles).
```

If `CLAUDE.md` mentions `OWNER_EMAIL`/`OWNER_PASSWORD` anywhere (check: `grep -n "OWNER_EMAIL\|OWNER_PASSWORD" CLAUDE.md`), update to `SUPERUSER_EMAIL`/`SUPERUSER_PASSWORD`. As of this plan's writing there's no such reference — `CLAUDE.md`'s "Config via `.env`" line doesn't enumerate individual variables — so this is likely a no-op; only act if the grep finds something.

- [ ] **Step 5: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: update CLAUDE.md for superuser roles"
```

---

## Self-Review Notes

**Spec coverage:** every section of the design doc maps to a task — data model (Task 1), terminology rename (Tasks 2-3, 7, 10), authorization matrix (Task 6), removed/added frontend surface (Tasks 12-14), mobile-visibility fix (Task 12). The `.env` caveat is honored as a manual step (Task 2, Step 6).

**Placeholder scan:** none found — the two soft spots from the first draft (exact `UsersContext` shape for `promote`/`demote`, exact current pt/en/es `profile.transferSuccessToast`/`transferSuccessDescription`/`transferOwnership` wording) were resolved by reading the actual files and are now concrete in Tasks 11 and 15.

**Type consistency:** `PromoteUser`/`DemoteUser` return `(UserModel, error)` in `service.go` (Task 6) and are mapped through `ToResponse` in `handler.go` (Task 6) the same way every other `UserModel`-returning handler does; `promoteUser`/`demoteUser` on the frontend (Task 11) return `Promise<UserResponse>` matching `updateUser`'s shape, consumed identically in `UsersProvider.tsx` and `ProfilePage.tsx`.
