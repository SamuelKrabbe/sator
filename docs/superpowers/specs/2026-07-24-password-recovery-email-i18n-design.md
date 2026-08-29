# Password recovery + admin-triggered email i18n

Date: 2026-07-24
Status: approved, pending implementation plan

## Problem

Staff/admin users (`internal/user/auth`, table `users`) have no self-service way
to recover access if they forget their password. Today the only fallback is
the owner manually resetting a user's password via `PATCH /users/{id}` in the
admin UI (still exists, kept as a fallback).

Separately, all three transactional emails the API sends (`invite`, `feedback`,
and the new `reset-password`) are hardcoded to Portuguese, even though
`admin/` (the only frontend that triggers `invite` and will trigger
`reset-password`) already has a working three-language switcher
(`admin/src/i18n`, `pt`/`en`/`es`, persisted to `localStorage` under
`sator-admin-language`) with no live caller wired to the backend.

Out of scope, explicitly: partner-brand recovery (code-based login, no
password to forget — not applicable), `app/`'s i18n (already correct, no
transactional email originates from `app/` today besides feedback, whose
recipient is internal support, not the reporter — stays Portuguese-only,
unchanged), and any change to `feedback/email.go`.

## Password recovery flow

### Schema

New migration (next sequential number after `00014`), same shape as
`00004_add_invite_token.sql`:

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

Kept separate from `invite_token`/`invite_token_expires_at` rather than
reused: `invite_token` means "no password set yet, this token creates the
first one"; `reset_token` means "a password already exists, this token
replaces it." Sharing one column means an in-flight invite and a password
reset request could silently invalidate each other with no signal to either
party. `sqlc generate` picks up the new columns automatically once the
queries below are added; `internal/db/sqlc/` is never hand-edited.

New queries in `internal/db/queries/users.sql`:

```sql
-- name: SetUserResetToken :exec
UPDATE users
SET reset_token = $2, reset_token_expires_at = $3, updated_at = NOW()
WHERE id = $1;

-- name: GetUserByResetToken :one
SELECT * FROM users
WHERE reset_token = $1 AND reset_token_expires_at > NOW();

-- name: ResetUserPassword :one
UPDATE users
SET
    password_hash            = $2,
    reset_token               = NULL,
    reset_token_expires_at    = NULL,
    invite_token               = NULL,
    invite_token_expires_at    = NULL,
    updated_at                = NOW()
WHERE id = $1
RETURNING id;
```

`ResetUserPassword` clears a stale `invite_token` too: once someone has
deliberately reset their password, a dangling invite link that would let a
password be set "for the first time" no longer makes sense to leave valid.

### Errors (`internal/my_errors/errors.go`)

```go
ErrInvalidResetToken = errors.New("invalid or expired reset token")
```

Mapped to the same `http.StatusUnauthorized`/`StatusBadRequest`-style bucket
as `ErrInvalidInviteToken`. Reuses existing `ErrMissingFields`,
`ErrInvalidTokenFmt`, `ErrPasswordTooShort`, `ErrRateLimitExceeded`,
`ErrEmailRequired`.

### Service (`internal/user/auth/service.go`)

```go
func (s *UserAuthService) RequestPasswordReset(ctx context.Context, email, appURL, lang string) error
func (s *UserAuthService) ResetPassword(ctx context.Context, token, password string) error
```

`RequestPasswordReset`:
1. `s.rl.Allow(clientIP)` — reuses the same per-IP `genericauth.RateLimiter`
   pattern as staff login (5/15min), a **separate limiter instance** from the
   login one (distinct abuse surface, shouldn't share budget).
2. Validate `appURL` against `cfg.AllowedInviteOrigins` (reuse
   `resolveInviteAppURL`-style check already in `internal/user/service.go` —
   move/export it, or duplicate the one-liner; decide in plan).
3. Look up user by email. **Always return `nil` from this method regardless
   of whether the user exists** — the handler always responds `202` with an
   identical body either way. Only if found: generate `uuid.New()` token, 1h
   expiry (`time.Now().Add(time.Hour)`), `SetUserResetToken`, send email via
   `EmailService.SendPasswordReset(toEmail, token, expiryHours, appURL, lang)`.
4. Errors that must reach the caller: rate-limit exceeded (step 1), invalid
   `appURL` (step 2). Anything from step 3 (user not found, email send
   failure) is swallowed to nil — logged, not surfaced (matches
   `SendInvite`'s existing "missing config = warn + no-op" convention for
   the not-configured case; send failures here specifically must not leak
   existence via a differing error path).

`ResetPassword`:
1. Parse/validate token format (reuse `AcceptUserInvite`'s `uuid.UUID{}.Scan`
   pattern), password length (reuse `minAcceptInvitePasswordLength = 8`).
2. `GetUserByResetToken` — not found or expired → `ErrInvalidResetToken`.
3. Hash password, `ResetUserPassword`.
4. `s.a.RevokeAllRefreshTokensBySubject(ctx, user.ID.String(), SubjectType)`
   — kills every other active session for that user. Wraps the
   currently-unused `AuthService.RevokeAllRefreshTokensBySubject`
   (`internal/auth/refresh.go:82`) into an actual caller for the first time.

### HTTP (`internal/user/auth/handler.go`, `internal/server/routes.go`)

Public routes, same section as existing `POST /auth/login`,
`POST /auth/accept-invite`:

```go
s.router.HandleFunc("POST "+api+"/auth/forgot-password", userAuthHandler.ForgotPassword)
s.router.HandleFunc("POST "+api+"/auth/reset-password", userAuthHandler.ResetPassword)
```

`ForgotPassword` handler: parses `{email, appURL, lang}`, extracts
`clientIP` (same `net.SplitHostPort`/`X-Forwarded-For`-behind-`trustProxy`
logic already in `Login`), calls the service, **always** writes
`202 Accepted` with a fixed body
(`{"message": "if that email exists, a reset link has been sent"}` — final
copy decided with the rest of the email text) regardless of the service
result, *except* it still surfaces `ErrRateLimitExceeded` as `429` (rate
limiting is not a secret) and `ErrInviteOriginNotAllowed`/malformed-body as
`400` (a broken `appURL` is a caller bug, not something to hide).

`ResetPassword` handler: parses `{token, password}`, calls service, maps
errors via `myerrors.HTTPStatus` (standard pattern), `204` on success.

## Email language plumbing

### Frontend (`admin/`)

`admin/src/features/users/api/users.ts`: `createUser` already sends
`appURL: window.location.origin` inline without the caller needing to pass
it. `lang` follows the same convention — read
`window.localStorage.getItem(LANGUAGE_STORAGE_KEY)` (imported from
`@/i18n`), default `"pt"` if unset/invalid (mirror `isLanguage` guard from
`LanguageProvider.tsx`), send as `lang` alongside `appURL`.

New `admin/src/features/auth/api/auth.ts` functions (exact placement per
existing file layout): `forgotPassword({email, appURL, lang})`,
`resetPassword({token, password})` — same `lang`-from-localStorage
convention.

New `ForgotPasswordPage`/`ResetPasswordPage` components alongside the
existing `AcceptInvitePage.tsx`, wired into `App.tsx` routing next to
`accept-invite`. `SignIn.tsx` gets a "forgot password?" link.

### Backend

New package `internal/emailtext`: per-language string tables for the two
templates that need them (`invite`, `reset_password`), keyed `pt`/`en`/`es`,
defaulting to `pt` on empty/unrecognized `lang` — mirrors the frontend's
`dictionaries[language]` lookup exactly:

```go
package emailtext

type InviteText struct {
    Subject, Heading, Body, ButtonLabel, Footer string
}

func Invite(lang string) InviteText { ... }       // switch lang, default "pt"
func PasswordReset(lang string) PasswordResetText { ... }
```

`internal/user/email.go`: extract the shared HTML shell (currently
duplicated inline per-template) into one `renderEmailHTML(heading, body,
buttonLabel, buttonURL, footer string) string` helper, used by both
`SendInvite` (now takes `lang string`, looks up `emailtext.Invite(lang)`)
and new `SendPasswordReset(toEmail, resetToken string, expiryHours int64,
appURL, lang string)`. This avoids hand-duplicating near-identical HTML six
times (2 flows × 3 languages) — a template + string table instead of six
HTML blobs.

`internal/feedback/email.go`: **unchanged**. No `lang` param — it emails
internal support in Portuguese regardless of the reporter's UI language.

Copy itself (subject lines, headings, body text, button labels, footer) gets
rewritten for clarity and consistent tone in all three languages as part of
this work — not a literal word-for-word translation of the current
Portuguese invite copy, and the reset-password email is new copy entirely.
Exact wording is an implementation-time deliverable, not fixed in this spec.

## Testing

Go (`go test ./... -race`, matches project convention):
- `internal/user/auth`: `RequestPasswordReset` — rate limit trips, unknown
  email still returns generic success, invalid `appURL` rejected,
  successful request sets token+expiry and calls the email sender.
  `ResetPassword` — invalid/expired/already-used token rejected, too-short
  password rejected, successful reset clears both token pairs, hashes the
  new password, and triggers `RevokeAllRefreshTokensBySubject` (verify via a
  fake token store, same pattern as
  `internal/partner_brands/auth/service_test.go`'s `fakeTokenStore`).
- `internal/emailtext`: default-to-`pt` on empty/unknown `lang`, all three
  known codes return non-empty distinct strings.

Frontend: no test suite currently documented in `CLAUDE.md` for `admin/`
beyond lint/build — flagged by the user as possibly outdated (an
end-to-end suite was reportedly added for both `app/` and `admin/`
recently). Not investigated as part of this spec; revisit `CLAUDE.md`'s
testing section separately. New admin pages verified manually (dev server +
browser) per this project's UI-change convention if no test runner is
confirmed to exist.
