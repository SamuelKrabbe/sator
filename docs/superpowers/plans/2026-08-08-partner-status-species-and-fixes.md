# Partner status, cultivar species, and four fixes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix five browser-found defects and add a `species` field to the cultivar entity, so deactivating a partner actually ends its brand session and the `app/` cultivar select groups by genus.

**Architecture:** Three independent components change in dependency order — `api/` first (error-code plumbing, then the partner-active middleware, then the species column), because both frontends consume what it produces. `admin/` and `app/` changes are then independent of each other and are never shared: every helper needed by both is written twice.

**Tech Stack:** Go 1.x + `net/http` + sqlc + goose (`api/`); Vite + React 19 + TypeScript + Chakra UI 3 + vitest (`app/`, `admin/`); Postgres.

**Spec:** `docs/superpowers/specs/2026-08-08-partner-status-species-and-fixes-design.md`

## Global Constraints

- `app/` and `admin/` share no package. Anything needed by both is written twice, independently. **Never import across the app boundary.**
- Sator has never deployed to production: delete and rename freely, no backward-compat shims, no redirects.
- Domain language is Portuguese in product copy; identifiers, DB columns, and routes are English.
- Every new user-facing string needs the key in **all three** locales: `src/i18n/translations/pt.ts`, `en.ts`, `es.ts`.
- Comments explain *why*, never *what*, and only where non-obvious. No comment that restates the line below it.
- Never hand-edit `api/internal/db/sqlc/` — run `sqlc generate` from `api/`.
- New domain errors go in `api/internal/my_errors/errors.go` **and** get a case in `HTTPStatus`.
- Never commit to `main`, never push, never `--force`.
- Anything behind `lazy()` must be imported by path and must not be re-exported from its feature barrel.
- jsdom passing is not evidence that an interaction works. Items 3, 4 and the nav-adjacent UI need a real Firefox check (no Chrome on this machine — use the `playwright-firefox` skill; full stack via `./run up`, always torn down with `./run down` in the same turn).
- Verification per component mirrors CI: `api/` → `.claude/skills/run-sator/scripts/verify-api.sh`; frontends → `.claude/skills/run-sator/scripts/verify-frontend.sh app|admin` (add `--full` before declaring a task done).

---

### Task 1: Reproduce or close the feedback-dialog defect

Item 4. Commit `c2760da` already fixed this symptom and has never been pushed, so Samuel's deployed build still shows it. This task establishes which. **Write no code unless it reproduces.**

**Files:**
- Modify: none, unless it reproduces
- Evidence: `.superpowers/sdd/2026-08-08-partner-status-species-and-fixes/task-1-report.md`

**Interfaces:**
- Consumes: nothing
- Produces: a ruling — `CLOSED_ALREADY_FIXED` or a fresh Phase-1 root cause for Task 1b

- [ ] **Step 1: Bring up the stack and drive both trigger paths**

Read `.claude/skills/playwright-firefox/SKILL.md` for the driving mechanics before writing the script. Note: `SUPERUSER_EMAIL` in `api/.env` is **quoted** — strip the surrounding quotes when using it, or login silently fails. A legal-consent gate stands in front of sign-in; dismiss it first.

Chain start, drive, and teardown in **one** Bash call — background processes do not reliably survive between calls:

```bash
.claude/skills/run-sator/scripts/with-stack.sh "node /tmp/claude-*/scratchpad/feedback-repro.mjs"
```

The script must, for **both** viewports (390px → drawer trigger, 1280px → popover trigger):
1. Sign into `app/` at `http://localhost:5173` with a valid 4-digit brand code.
2. Open the account surface.
3. Click the Suporte row.
4. Assert the feedback dialog is present **and still present 1500ms later** — the defect is that it mounts and then dismounts, so an immediate assertion passes on a broken build.

Assert programmatically (`document.querySelector`, `getBoundingClientRect`), not by screenshot. Screenshot only on failure.

- [ ] **Step 2: Check the one other same-tick open/close pair**

In the same browser session, open `GeneratePDFDialog` and then `PdfPreviewDialog` from a completed calculation. Record whether the preview dialog survives 1500ms. **Do not fix it** — it is P5's, per CLAUDE.md's open-debt list. Record the result only.

- [ ] **Step 3: Rule and report**

If the dialog survives in both paths: write `CLOSED_ALREADY_FIXED` in the report with the assertion output, and stop. The item is done.

If it reproduces: `c2760da`'s root cause is known-incomplete. Do **not** patch over it. Start `superpowers:systematic-debugging` from Phase 1, record the new root cause in the report, and report `BLOCKED` so the controller can insert a fix task with the real cause.

- [ ] **Step 4: Commit (only if Step 2's result is worth recording)**

```bash
git add docs/superpowers/plans/2026-08-08-partner-status-species-and-fixes.md
git commit -m "docs: record feedback-dialog and PDF-preview dialog reproduction results"
```

---

### Task 2: API — machine-readable error codes

Item 3, layer 0. Today `helpers.WriteError` emits `{"status":403,"error":"partner is not active"}`. The frontend can only match the English prose, which is the failure mode CLAUDE.md already warns about for SSE entity literals.

**Files:**
- Modify: `api/internal/helpers/helpers.go`
- Test: `api/internal/helpers/helpers_test.go` (create if absent)

**Interfaces:**
- Consumes: nothing
- Produces: `helpers.WriteErrorCode(w http.ResponseWriter, status int, err error, code string)`; JSON body field `code`

- [ ] **Step 1: Write the failing test**

```go
func TestWriteErrorCodeIncludesCode(t *testing.T) {
	rec := httptest.NewRecorder()
	helpers.WriteErrorCode(rec, http.StatusForbidden, myerrors.ErrPartnerInactive, "partner_inactive")

	var body struct {
		Status int    `json:"status"`
		Error  string `json:"error"`
		Code   string `json:"code"`
	}
	if err := json.NewDecoder(rec.Body).Decode(&body); err != nil {
		t.Fatalf("decode: %v", err)
	}
	if body.Code != "partner_inactive" {
		t.Errorf("code = %q, want %q", body.Code, "partner_inactive")
	}
	if body.Status != http.StatusForbidden {
		t.Errorf("status = %d, want 403", body.Status)
	}
}

func TestWriteErrorOmitsCode(t *testing.T) {
	rec := httptest.NewRecorder()
	helpers.WriteError(rec, http.StatusNotFound, errors.New("nope"))

	if strings.Contains(rec.Body.String(), `"code"`) {
		t.Errorf("WriteError must not emit a code field, got %s", rec.Body.String())
	}
}
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd api && go test ./internal/helpers/ -run TestWriteError -v`
Expected: FAIL, `undefined: helpers.WriteErrorCode`

- [ ] **Step 3: Implement**

In `api/internal/helpers/helpers.go`, add the field to `Response`:

```go
type Response struct {
	Status int    `json:"status"`
	Data   any    `json:"data,omitempty"`
	Error  string `json:"error,omitempty"`
	// Stable identifier a client can branch on. The Error string is prose and
	// may be reworded; this may not.
	Code string `json:"code,omitempty"`
}
```

Refactor `WriteError` to delegate, preserving its exact current behaviour (including the 5xx detail-suppression and server-side log):

```go
func WriteError(w http.ResponseWriter, status int, err error) {
	WriteErrorCode(w, status, err, "")
}

func WriteErrorCode(w http.ResponseWriter, status int, err error, code string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)

	msg := "unknown error"
	if err != nil {
		msg = err.Error()
	}

	if status >= http.StatusInternalServerError {
		if err != nil {
			log.Printf("internal error handling request: %v", err)
		}
		msg = "internal server error"
		code = ""
	}

	resp := Response{Status: status, Error: msg, Code: code}
	_ = json.NewEncoder(w).Encode(resp)
}
```

`code` is cleared on 5xx for the same reason `msg` is: a code is a contract, and no 5xx has one.

- [ ] **Step 4: Run the tests**

Run: `cd api && go test ./internal/helpers/ -v`
Expected: PASS

- [ ] **Step 5: Full API verification and commit**

Run: `.claude/skills/run-sator/scripts/verify-api.sh`

```bash
git add api/internal/helpers/
git commit -m "feat(api): add a machine-readable code to error responses"
```

---

### Task 3: API — reject deactivated partners on request and refresh

Item 3, layers 1 and 2. Today `partner_is_active` is read **only** at login (`api/internal/partner_brands/auth/service.go:72`); a live JWT and the refresh endpoint both ignore it entirely.

**Files:**
- Create: `api/internal/auth/require_active_partner.go`
- Create: `api/internal/auth/require_active_partner_test.go`
- Modify: `api/internal/db/queries/partner_brands.sql`
- Modify: `api/internal/server/routes.go:103-105` (the `protected` / `brandOnly` wrappers) and the brand refresh registration at line 120
- Modify: `api/internal/server/routes.go` `handleSessionRefresh`

**Interfaces:**
- Consumes: `helpers.WriteErrorCode` (Task 2)
- Produces: `auth.RequireActivePartner(q sqlc.Querier) func(http.Handler) http.Handler`; sqlc method `GetPartnerActiveByBrandID(ctx, uuid.UUID) (bool, error)`; the wire-visible error code string `"partner_inactive"`

- [ ] **Step 1: Add the query**

Append to `api/internal/db/queries/partner_brands.sql`. Narrow on purpose — the middleware runs on every authenticated brand request and must not drag `GetPartnerBrandByID`'s logo join with it:

```sql
-- name: GetPartnerActiveByBrandID :one
SELECT p.is_active
FROM partner_brands pb
JOIN partners p ON p.id = pb.partner_id
WHERE pb.id = $1;
```

- [ ] **Step 2: Regenerate sqlc**

Run: `cd api && sqlc generate`
Expected: `internal/db/sqlc/` gains `GetPartnerActiveByBrandID` on `Querier`. Never hand-edit those files.

- [ ] **Step 3: Write the failing middleware test**

`api/internal/auth/require_active_partner_test.go`. Use the existing fake querier pattern in `api/internal/testutil/` — read it first rather than inventing a second one.

```go
func TestRequireActivePartner(t *testing.T) {
	brandID := uuid.New()

	tests := []struct {
		name        string
		subjectType string
		active      bool
		wantStatus  int
		wantCode    string
	}{
		{"active brand passes", partnerauth.SubjectType, true, http.StatusOK, ""},
		{"inactive brand is rejected", partnerauth.SubjectType, false, http.StatusForbidden, "partner_inactive"},
		{"staff session is never checked", userauth.SubjectType, false, http.StatusOK, ""},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			q := &fakeQuerier{partnerActive: tt.active}
			next := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(http.StatusOK)
			})

			claims := &auth.Claims{SubjectID: brandID.String(), SubjectType: tt.subjectType}
			req := httptest.NewRequest("GET", "/whatever", nil).
				WithContext(context.WithValue(context.Background(), auth.ClaimsKey, claims))
			rec := httptest.NewRecorder()

			auth.RequireActivePartner(q)(next).ServeHTTP(rec, req)

			if rec.Code != tt.wantStatus {
				t.Fatalf("status = %d, want %d", rec.Code, tt.wantStatus)
			}
			if tt.wantCode != "" && !strings.Contains(rec.Body.String(), tt.wantCode) {
				t.Errorf("body %s missing code %q", rec.Body.String(), tt.wantCode)
			}
		})
	}
}
```

The `"staff session is never checked"` case is the one that matters most: `protected` serves both subject types, and a staff session has no partner at all.

- [ ] **Step 4: Run it and watch it fail**

Run: `cd api && go test ./internal/auth/ -run TestRequireActivePartner -v`
Expected: FAIL, `undefined: auth.RequireActivePartner`

- [ ] **Step 5: Implement the middleware**

`api/internal/auth/require_active_partner.go`:

```go
package auth

import (
	"net/http"

	"github.com/google/uuid"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

// Wire contract, not prose: app/ branches on this to force a sign-out. Renaming
// it silently breaks that branch — the two literals are separately maintained.
const CodePartnerInactive = "partner_inactive"

// Kept out of RequireAuth deliberately: RequireAuth is cookie-generic, shared by
// both auth systems, and has no DB access. Composing instead of widening keeps
// the staff path free of a query it can never need.
func RequireActivePartner(q sqlc.Querier) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, err := GetClaimsFromContext(r.Context())
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrUnauthenticated)
				return
			}

			// `protected` admits staff sessions too, and they have no partner.
			if claims.SubjectType != PartnerBrandSubjectType {
				next.ServeHTTP(w, r)
				return
			}

			brandID, err := uuid.Parse(claims.SubjectID)
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidTokenClaims)
				return
			}

			active, err := q.GetPartnerActiveByBrandID(r.Context(), brandID)
			if err != nil {
				// The brand behind a valid token no longer resolves — fail closed.
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, CodePartnerInactive)
				return
			}
			if !active {
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, CodePartnerInactive)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
```

`PartnerBrandSubjectType` must be a constant in `internal/auth`, not an import of `internal/partner_brands/auth` — that package already imports `internal/auth`, and importing back creates a cycle. Declare `const PartnerBrandSubjectType = "partner_brand"` in `internal/auth` and have `partnerauth.SubjectType` reference it, so the two can never drift.

- [ ] **Step 6: Run the tests**

Run: `cd api && go test ./internal/auth/ -v`
Expected: PASS

- [ ] **Step 7: Wire it into the routes**

In `api/internal/server/routes.go`, beside the existing wrappers (lines 103-105):

```go
requireActivePartner := auth.RequireActivePartner(s.queries)

protected := func(h http.HandlerFunc) http.Handler {
	return csrfProtect(requireAuth(requireActivePartner(h)))
}
staffOnly := func(h http.HandlerFunc) http.Handler {
	return csrfProtect(requireStaffAuth(requireStaff(h)))
}
brandOnly := func(h http.HandlerFunc) http.Handler {
	return csrfProtect(requireBrandAuth(requireBrand(requireActivePartner(h))))
}
// Sign-out must stay reachable for a deactivated brand, or its refresh token
// is never revoked and the user can't clear their own session.
brandOnlyNoActiveCheck := func(h http.HandlerFunc) http.Handler {
	return csrfProtect(requireBrandAuth(requireBrand(h)))
}
```

Change **only** the `POST /auth/brand/logout` registration to `brandOnlyNoActiveCheck`. Every other `brandOnly` route keeps the check. Verify with `grep -n 'brandOnly' internal/server/routes.go` that exactly one call site uses the exempt wrapper.

- [ ] **Step 8: Add the refresh check (layer 2)**

`handleSessionRefresh` (`routes.go:218`) is shared by both auth systems. Give it an optional post-validation hook rather than branching on subject type inside it:

```go
func (s *Server) handleSessionRefresh(
	genericAuth *auth.AuthService,
	refreshCookieName, authCookieName string,
	checkSubject func(ctx context.Context, subjectID string) error,
) http.HandlerFunc {
```

After `RefreshAccessToken` succeeds, and before setting cookies:

```go
if checkSubject != nil {
	claims, cerr := genericAuth.ValidateAccessToken(accessToken)
	if cerr != nil {
		helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidToken)
		return
	}
	if err := checkSubject(r.Context(), claims.SubjectID); err != nil {
		// Without the revoke, the client silently re-authenticates on the next tick.
		_ = genericAuth.RevokeRefreshToken(r.Context(), cookie.Value)
		helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, auth.CodePartnerInactive)
		return
	}
}
```

Register the staff refresh with `nil` and the brand refresh with a closure that parses the id and calls `s.queries.GetPartnerActiveByBrandID`, returning `myerrors.ErrPartnerInactive` when it is false or the lookup fails.

- [ ] **Step 9: Test the refresh path**

Add to the existing server tests: a brand refresh against an inactive partner returns 403 with code `partner_inactive`, and a staff refresh is unaffected (still 204). Follow whatever fake/stub the neighbouring server tests already use.

Run: `.claude/skills/run-sator/scripts/verify-api.sh`
Expected: PASS

- [ ] **Step 10: Commit**

```bash
git add api/
git commit -m "feat(api): end brand sessions when their partner is deactivated"
```

---

### Task 4: `app/` — forced sign-out and the `/sign-in` banner

Item 3, layer 3 plus the UX. `AuthProvider` **already** re-syncs the partner on every `partners` SSE event (`app/src/features/auth/context/AuthProvider.tsx:102-109`) and swallows the failure — that existing call becomes the re-validation once Task 3 lands, so no new endpoint and no extra round-trip.

**Files:**
- Modify: `app/src/lib/api/helpers.ts`
- Modify: `app/src/features/auth/context/AuthProvider.tsx:65-129`
- Modify: `app/src/features/auth/components/SignIn.tsx`
- Modify: `app/src/i18n/translations/pt.ts`, `en.ts`, `es.ts`
- Test: `app/src/features/auth/context/AuthProvider.test.tsx` (create if absent), `app/src/features/auth/components/SignIn.test.tsx`

**Interfaces:**
- Consumes: the 403 body `{"code":"partner_inactive"}` from Task 3
- Produces: `class ApiError extends Error { status: number; code: string }` exported from `@/lib/api`; router state `{ reason: "partner_inactive" }` on `/sign-in`

- [ ] **Step 1: Write the failing `ApiError` test**

`app/src/lib/api/helpers.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { ApiError, parseResponse } from './helpers'

describe('parseResponse', () => {
  it('throws an ApiError carrying status and code', async () => {
    const res = new Response(
      JSON.stringify({ status: 403, error: 'partner is not active', code: 'partner_inactive' }),
      { status: 403 },
    )
    await expect(parseResponse(res, 'fallback')).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ApiError)
      expect(err).toBeInstanceOf(Error)
      expect((err as ApiError).status).toBe(403)
      expect((err as ApiError).code).toBe('partner_inactive')
      expect((err as ApiError).message).toBe('partner is not active')
      return true
    })
  })

  it('still throws for a body with no code', async () => {
    const res = new Response(JSON.stringify({ error: 'boom' }), { status: 500 })
    await expect(parseResponse(res, 'fallback')).rejects.toThrow('boom')
  })
})
```

- [ ] **Step 2: Run it and watch it fail**

Run: `cd app && npx vitest run src/lib/api/helpers.test.ts`
Expected: FAIL, `ApiError` is not exported

- [ ] **Step 3: Implement `ApiError`**

In `app/src/lib/api/helpers.ts`:

```ts
// Extends Error so every existing `catch (err) { err instanceof Error }` site
// keeps working unchanged; the extra fields are additive.
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string) {
    super(message)
    this.name = 'ApiError'
  }
}

export async function parseResponse<T>(res: Response, errorMsg: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new ApiError(body?.error ?? errorMsg, res.status, body?.code ?? '')
  }
  if (res.status === 204 || res.headers.get("content-length") === "0") {
    return undefined as T
  }
  const json = await res.json()
  return json.data ?? json
}
```

- [ ] **Step 4: Run it and watch it pass**

Run: `cd app && npx vitest run src/lib/api/helpers.test.ts`
Expected: PASS

- [ ] **Step 5: Write the failing forced-sign-out test**

`app/src/features/auth/context/AuthProvider.test.tsx`. Mount `AuthProvider` with a cached brand, mock `getPartnerByID` to reject with `new ApiError('partner is not active', 403, 'partner_inactive')`, fire a `partners` event through the events context, and assert:

```ts
it('signs out when the partner-sync call reports the partner is inactive', async () => {
  // ...render with a cached brand and a mocked getPartnerByID rejection...
  await waitFor(() => {
    expect(navigate).toHaveBeenCalledWith('/sign-in', { state: { reason: 'partner_inactive' } })
  })
  expect(localStorage.getItem(`${APP_NAMESPACE}:partner_brand`)).toBeNull()
  expect(deleteAllStandards).toHaveBeenCalled()
})

it('does not sign out when the partner sync fails for any other reason', async () => {
  // ...same, but reject with new TypeError('Failed to fetch')...
  await waitFor(() => expect(console.error).toHaveBeenCalled())
  expect(navigate).not.toHaveBeenCalled()
  expect(localStorage.getItem(`${APP_NAMESPACE}:partner_brand`)).not.toBeNull()
})
```

The second case is load-bearing: a network blip must never sign anyone out. Follow the existing provider-test setup in `app/src/test/utils.tsx` rather than inventing a new harness.

- [ ] **Step 6: Run it and watch it fail**

Run: `cd app && npx vitest run src/features/auth/context/AuthProvider.test.tsx`
Expected: FAIL — no navigate call

- [ ] **Step 7: Implement `clearSession` and the forced path**

In `AuthProvider.tsx`, extract the local teardown out of `handleLogout`:

```ts
const clearSession = useCallback((reason?: 'partner_inactive') => {
    setBrand(null)
    void deleteAllStandards()
    void deleteAllBrsStandards()
    clearCultivarStandardFromSession()
    sessionStorage.removeItem(CALCULATOR_COMPARISONS_STORAGE_KEY)
    navigate('/sign-in', reason ? { state: { reason } } : undefined)
}, [navigate])

const handleLogout = async () => {
    try {
        await logout()
    } finally {
        // finally, not sequential: a failed revoke must not strand the user
        // looking signed in with no way out.
        clearSession()
    }
}
```

In `syncPartnerToDB`'s catch, branch before the existing log:

```ts
} catch (err) {
    if (err instanceof ApiError && err.code === 'partner_inactive') {
        clearSession('partner_inactive')
        return
    }
    console.error("[AuthProvider] Failed to background-sync partner:", err)
}
```

`clearSession` must be declared before `syncPartnerToDB` and listed in its dependency array.

- [ ] **Step 8: Run the tests**

Run: `cd app && npx vitest run src/features/auth/`
Expected: PASS

- [ ] **Step 9: Add the three locale keys**

In `app/src/i18n/translations/pt.ts`, under the `signIn` group:

```ts
partnerInactiveBanner: 'Este acesso foi desativado. Entre em contato com seu parceiro.',
```

`en.ts`: `'This access has been deactivated. Please contact your partner.'`
`es.ts`: `'Este acceso fue desactivado. Póngase en contacto con su socio.'`

The wording stays vague about account state on purpose — it must not confirm whether a given brand code exists.

- [ ] **Step 10: Render the banner in `SignIn`**

In `app/src/features/auth/components/SignIn.tsx`, read the reason from router state and render a persistent inline banner above the code field — not a toast, which would fire during the route change and be missed:

```tsx
const location = useLocation()
const wasDeactivated = (location.state as { reason?: string } | null)?.reason === 'partner_inactive'
```

```tsx
{wasDeactivated && (
  <Box
    role="status"
    bg="warning.50"
    _dark={{ bg: 'warning.900', borderColor: 'warning.700' }}
    borderWidth="1px"
    borderColor="warning.200"
    borderRadius="control"
    px={4}
    py={3}
    mb={4}
  >
    <Text textStyle="bodySm" color="text">{t('signIn.partnerInactiveBanner')}</Text>
  </Box>
)}
```

Match the surrounding file's existing token usage — read it before writing, and use whatever error/warning surface pattern is already there rather than introducing a new one.

- [ ] **Step 11: Test the banner**

Add to `SignIn.test.tsx`: rendering at `/sign-in` with `state: { reason: 'partner_inactive' }` shows the message; rendering with no state does not.

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`
Expected: PASS

- [ ] **Step 12: Commit**

```bash
git add app/
git commit -m "feat(app): sign out and explain when a partner is deactivated"
```

---

### Task 5: `admin/` — a legible partner status indicator

Item 1. `PartnersGrid.tsx:251-260` renders a 6px dot plus 12px text; active (`pasture.500`) and inactive (`warning.600`) are the same shape at the same weight in the same slot, so hue is the only signal — at a size where hue does not reliably read.

**Files:**
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx:251-260` and the card wrapper at ~line 240
- Test: `admin/src/features/partners/components/PartnersGrid.test.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: nothing consumed by later tasks

- [ ] **Step 1: Write the failing test**

```tsx
it('marks an inactive partner with a filled chip and a dimmed info block', () => {
  renderWithProviders(<PartnersGrid />, { partners: [inactivePartner, activePartner] })

  const inactiveChip = screen.getByTestId(`partner-status-${inactivePartner.id}`)
  expect(inactiveChip).toHaveTextContent('Inativo')
  expect(screen.getByTestId(`partner-info-${inactivePartner.id}`)).toHaveStyle({ opacity: '0.6' })
  expect(screen.getByTestId(`partner-info-${activePartner.id}`)).not.toHaveStyle({ opacity: '0.6' })
})
```

Reuse the existing fixtures in `PartnersGrid.test.tsx` (see `is_active: true` at line 81) rather than adding new ones.

- [ ] **Step 2: Run it and watch it fail**

Run: `cd admin && npx vitest run src/features/partners/components/PartnersGrid.test.tsx`
Expected: FAIL, no element with that test id

- [ ] **Step 3: Replace the dot+text pair with a chip**

```tsx
<Box
    data-testid={`partner-status-${partner.id}`}
    px={2}
    py={0.5}
    borderRadius="full"
    flexShrink={0}
    textStyle="label"
    bg={partner.is_active ? "secondaryContainer" : { _light: "warning.100", _dark: "warning.900" }}
    color={partner.is_active ? "onSecondaryContainer" : { _light: "warning.800", _dark: "warning.200" }}
>
    {partner.is_active ? t('partners.activeStatus') : t('partners.inactiveStatus')}
</Box>
```

A filled chip differs from an unfilled one in area, not only hue, so it survives peripheral vision and colour-vision deficiency.

- [ ] **Step 4: Dim the inactive card's info block**

Add `data-testid={`partner-info-${partner.id}`}` and `opacity={partner.is_active ? 1 : 0.6}` to the **info** `<Box>` at ~line 246 only. Do **not** dim the action row — dimming a control the user still needs to click is a usability regression, and the reactivate button lives there.

- [ ] **Step 5: Run the tests**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add admin/src/features/partners/
git commit -m "fix(admin): make partner active/inactive state legible at a glance"
```

---

### Task 6: `admin/` — responsive active/inactive toggle

Item 2. `handleToggleActive` (`PartnersGrid.tsx:117`) awaits the write, then calls `refetch()`, and the SSE `partners` broadcast triggers a third sync. Nothing in the UI changes between pointerdown and the response, so the click looks ignored.

**Files:**
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx:117-138` and the action row at ~line 328-340
- Test: `admin/src/features/partners/components/PartnersGrid.test.tsx`

**Interfaces:**
- Consumes: Task 5's `data-testid={`partner-status-${id}`}`
- Produces: nothing consumed by later tasks

- [ ] **Step 1: Write the failing tests**

**`renderWithProviders` does not exist in this codebase — do not use it.** The
snippets below are pseudocode for *what to assert*, not for how to render.
`admin/`'s tests render the whole authenticated app and drive it: they
`vi.hoisted` + `vi.mock` the feature API barrels, then use `loginAs` /
`acceptLegalTerms` from `@/test/utils` and seed the mocked fetchers' resolved
values. Read the existing tests in the file you are editing and follow that
convention exactly; translate each assertion below into it.

```tsx
it('flips the status chip immediately, before the write resolves', async () => {
  let resolveUpdate: (v: unknown) => void
  const update = vi.fn(() => new Promise((r) => { resolveUpdate = r }))
  renderWithProviders(<PartnersGrid />, { partners: [activePartner], update })

  await userEvent.click(screen.getByLabelText('Desativar parceiro'))

  expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Inativo')
  resolveUpdate!({ ...activePartner, is_active: false })
})

it('reverts the chip when the write fails', async () => {
  const update = vi.fn().mockRejectedValue(new Error('nope'))
  renderWithProviders(<PartnersGrid />, { partners: [activePartner], update })

  await userEvent.click(screen.getByLabelText('Desativar parceiro'))

  await waitFor(() => {
    expect(screen.getByTestId(`partner-status-${activePartner.id}`)).toHaveTextContent('Ativo')
  })
})

it('ignores a second click while the write is in flight', async () => {
  let resolveUpdate: (v: unknown) => void
  const update = vi.fn(() => new Promise((r) => { resolveUpdate = r }))
  renderWithProviders(<PartnersGrid />, { partners: [activePartner], update })

  const button = screen.getByLabelText('Desativar parceiro')
  await userEvent.click(button)
  await userEvent.click(button)

  expect(update).toHaveBeenCalledTimes(1)
  resolveUpdate!({ ...activePartner, is_active: false })
})

it('does not refetch the whole list after a toggle', async () => {
  const refetch = vi.fn()
  renderWithProviders(<PartnersGrid />, { partners: [activePartner], refetch })

  await userEvent.click(screen.getByLabelText('Desativar parceiro'))

  await waitFor(() => expect(screen.getByText(/desativado/i)).toBeInTheDocument())
  expect(refetch).not.toHaveBeenCalled()
})
```

Use the aria-labels the component already sets (`t('partners.deactivateAria')` / `activateAria`, line 330) — resolve their real Portuguese values from `admin/src/i18n/translations/pt.ts` and use those literals.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd admin && npx vitest run src/features/partners/components/PartnersGrid.test.tsx`
Expected: FAIL — chip does not flip early, `refetch` is called

- [ ] **Step 3: Add the optimistic state**

```tsx
const [togglingId, setTogglingId] = useState<string | null>(null)
// Keyed by id, not a single boolean: the optimistic value has to survive the
// provider's own state patch landing mid-flight.
const [optimisticActive, setOptimisticActive] = useState<Record<string, boolean>>({})
```

Derive the rendered value once, near the top of the map callback, and use it for **both** the chip and the button's icon/aria-label:

```tsx
const isActive = optimisticActive[partner.id] ?? partner.is_active
```

Replace every `partner.is_active` inside the card body with `isActive`.

- [ ] **Step 4: Rewrite the handler**

```tsx
const handleToggleActive = async (partner: PartnerResponse) => {
    if (togglingId) return
    const next = !partner.is_active
    setTogglingId(partner.id)
    setOptimisticActive((prev) => ({ ...prev, [partner.id]: next }))
    try {
        await update(partner.id, { is_active: next })
        toaster.create({
            title: next ? t('partners.activatedToast') : t('partners.deactivatedToast'),
            description: next
                ? t('partners.activatedDescription', { name: partner.name })
                : t('partners.deactivatedDescription', { name: partner.name }),
            type: "success",
            duration: 3000,
            closable: true,
        });
    } catch {
        setOptimisticActive((prev) => {
            const { [partner.id]: _dropped, ...rest } = prev
            return rest
        })
        toaster.create({
            title: t('partners.statusUpdateErrorToast'),
            description: t('partners.statusUpdateErrorDescription'),
            type: "error",
            duration: 4000,
            closable: true,
        });
    } finally {
        setTogglingId(null)
    }
};
```

Three deliberate changes beyond the optimistic flip:

- `refetch()` is **deleted**. `PartnersProvider.update` (`context/PartnersProvider.tsx:101-103`) already patches the partner into state from the response, and the `partners` SSE broadcast covers the second-admin case.
- The toast wording now derives from `next`, not `partner.is_active` — the old code read the pre-click value, which was only correct by accident.
- `togglingId` gates re-entry, so a double click cannot queue two writes.

- [ ] **Step 5: Show the pending state**

On the power button (~line 328): `loading={togglingId === partner.id}` and `disabled={togglingId !== null && togglingId !== partner.id}`. Every other action button on the same card gets `disabled={togglingId === partner.id}`.

- [ ] **Step 6: Run the tests**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add admin/src/features/partners/
git commit -m "fix(admin): make the partner active toggle respond on click"
```

---

### Task 7: `app/` — keep the standard select in the focus chain while it loads

Item 5. Root cause, confirmed by reading the chain: `FormSelect` calls `focusNextField(trigger, 100)` (`components/common/FormSelect.tsx:45`); `focusNextField` (`utils/dom.ts:23`) resolves "next field" from the **live DOM 100ms later**; `SPVCalculator.tsx:165` has swapped the standard `FormSelect` for a `<Skeleton>` by then. A Skeleton is a `div`, absent from `FOCUSABLE_SELECTOR`, so index+1 resolves to the *method* select — and `focusNextField` then `.click()`s it open (dom.ts:33) because it is a `role="combobox"` button.

Only the BRS path hits it: choosing a BRS cultivar flips `is_brs`, which refetches the BRS-resolved standards, which is the only path that raises `standardsLoading`.

**Files:**
- Modify: `app/src/components/common/FormSelect.tsx`
- Modify: `app/src/features/calculator/components/SPVCalculator.tsx:165-181`
- Test: `app/src/features/calculator/components/SPVCalculator.test.tsx`

**Interfaces:**
- Consumes: nothing
- Produces: `FormSelect` prop `loading?: boolean` (default `false`)

- [ ] **Step 1: Write the failing test**

```tsx
it('keeps the standard select in the focus chain while its options load', async () => {
  renderCalculator({ standardsLoading: true })

  const triggers = Array.from(
    document.querySelectorAll('button[role="combobox"]:not([aria-hidden="true"])'),
  )

  // Cultivar, standard, method — the standard trigger must not vanish while
  // loading, or focusNextField advances past it into the method select.
  expect(triggers).toHaveLength(3)
  expect(triggers[1]).toHaveAttribute('aria-busy', 'true')
})

it('does not open the method select when a BRS cultivar starts a standards load', async () => {
  const { rerender } = renderCalculator({ standardsLoading: false })

  await userEvent.click(screen.getByRole('combobox', { name: /cultivar/i }))
  await userEvent.click(screen.getByRole('option', { name: brsCultivar.name }))
  rerender(calculatorWith({ standardsLoading: true }))

  await act(() => new Promise((r) => setTimeout(r, 150)))

  const method = screen.getByRole('combobox', { name: /método/i })
  expect(method).toHaveAttribute('aria-expanded', 'false')
})
```

**`renderCalculator` does not exist — do not use it.** The snippets above are
pseudocode for *what to assert*. `SPVCalculator.test.tsx` has no render helper:
it defines `brand()`, `cultivar()` and `standards()` fixture factories and
drives the mocked API barrels directly. Read that file and follow its existing
convention, translating each assertion above into it.

Resolve the real accessible names from `app/src/i18n/translations/pt.ts`
(`calculator.cultivarLabel`, `calculator.methodLabel`) and use those literals.

- [ ] **Step 2: Run them and watch them fail**

Run: `cd app && npx vitest run src/features/calculator/components/SPVCalculator.test.tsx`
Expected: FAIL — only 2 comboboxes while loading

- [ ] **Step 3: Add `loading` to `FormSelect`**

```tsx
type Props = {
    // ...existing props...
    /** Options are still loading. The trigger stays mounted and focusable — a
        removed field silently drops out of focusNextField's DOM-order chain and
        the advance lands on the field after it. */
    loading?: boolean;
}
```

In the component:

```tsx
export function FormSelect({ label, value, options, onChange, advanceOnSelect = true, disabled = false, loading = false, errorText }: Props) {
```

- `Select.Root` gets `open={loading ? false : undefined}` so a `focusNextField` `.click()` cannot pop an empty listbox.
- `Select.Trigger` gets `aria-busy={loading || undefined}`.
- `Select.IndicatorGroup` renders a `<Spinner size="xs" color="muted" />` in place of `<Select.Indicator />` while loading.
- **Do not** pass `disabled` when loading: `FOCUSABLE_SELECTOR` (`utils/dom.ts:18`) excludes `button:disabled`, which would reproduce the exact skip this task fixes.

Auto-open when the options land on a trigger that already holds focus, so the keyboard-only fill the advance chain exists to provide is not interrupted:

```tsx
const wasLoading = useRef(loading)
useEffect(() => {
    const justFinished = wasLoading.current && !loading
    wasLoading.current = loading
    // Scoped to "we are the focused element", so this can never steal focus.
    if (justFinished && document.activeElement === triggerRef.current) {
        triggerRef.current?.click()
    }
}, [loading])
```

- [ ] **Step 4: Use it in `SPVCalculator`**

Delete the `standardsLoading ? <Stack><Skeleton/>…</Stack> :` branch at `SPVCalculator.tsx:165-170` entirely. Render the `FormSelect` unconditionally with `loading={standardsLoading}`. Remove the now-unused `Skeleton` import if nothing else in the file uses it.

- [ ] **Step 5: Run the tests**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add app/src/components/common/FormSelect.tsx app/src/features/calculator/
git commit -m "fix(app): keep the standard select focusable while BRS standards load"
```

---

### Task 8: API — the `species` column, enum, and endpoint

Item 6, backend. Nullable column, hardcoded enum in the API, no CRUD, no Postgres enum type.

**Files:**
- Create: `api/internal/db/migrations/00020_add_cultivar_species.sql`
- Create: `api/internal/cultivar/species.go`
- Create: `api/internal/cultivar/species_test.go`
- Modify: `api/internal/db/queries/cultivars.sql` (every column list)
- Modify: `api/internal/cultivar/{model.go,dto.go,mapper.go,service.go,handler.go}`
- Modify: `api/internal/my_errors/errors.go`
- Modify: `api/internal/server/routes.go`
- Modify: `VERSION` via `./bump-version.sh minor`

**Interfaces:**
- Consumes: nothing
- Produces: `GET /api/v{major}/cultivars/species` → `{"data":[{"value":"Urochloa brizantha","genus":"Brachiaria","label":"Brachiaria brizantha"},…]}`; `CultivarResponse.species` / `.species_genus` / `.species_label` (all `*string`, the latter two computed in the mapper, never stored); `CultivarCreateRequest.Species` / `CultivarUpdateRequest.Species` (`*string`)

- [ ] **Step 1: Write the migration**

`api/internal/db/migrations/00020_add_cultivar_species.sql`, following `00019`'s goose annotation style:

```sql
-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivars ADD COLUMN species TEXT;
CREATE INDEX idx_cultivars_species ON cultivars(species);
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
DROP INDEX IF EXISTS idx_cultivars_species;
ALTER TABLE cultivars DROP COLUMN species;
-- +goose StatementEnd
```

No backfill. Guessing a binomial for an existing row in SQL is how wrong taxonomy becomes permanent — those rows stay `NULL` and are filled through the admin UI.

- [ ] **Step 2: Write the failing enum test**

`api/internal/cultivar/species_test.go`:

```go
func TestSpeciesListIsWellFormed(t *testing.T) {
	if len(cultivar.SpeciesList) == 0 {
		t.Fatal("species list is empty")
	}
	seen := map[string]bool{}
	for _, s := range cultivar.SpeciesList {
		if seen[s.Value] {
			t.Errorf("duplicate species value %q", s.Value)
		}
		seen[s.Value] = true

		if got := len(strings.Fields(s.Value)); got != 2 {
			t.Errorf("species %q has %d words, want 2", s.Value, got)
		}
		if s.Label == "" {
			t.Errorf("species %q has no label", s.Value)
		}
		if s.Genus == "" {
			t.Errorf("species %q has no genus", s.Value)
		}
		// The whole point of the Genus field: it is the trade name, which for
		// the renamed genera is NOT the first word of the accepted binomial.
		if strings.Contains(s.Genus, " ") {
			t.Errorf("genus %q must be a single word", s.Genus)
		}
	}
}

func TestRenamedGeneraDisplayTheTradeName(t *testing.T) {
	// Brazilian agro says Brachiaria and Panicum; the taxonomy says Urochloa
	// and Megathyrsus. Storing the accepted name and displaying the trade name
	// is the whole reconciliation — if these two flip, every group header in
	// app/'s cultivar select shows a name no customer recognises.
	want := map[string]string{
		"Urochloa brizantha":  "Brachiaria",
		"Urochloa decumbens":  "Brachiaria",
		"Megathyrsus maximus": "Panicum",
	}
	for _, s := range cultivar.SpeciesList {
		if w, ok := want[s.Value]; ok && s.Genus != w {
			t.Errorf("%s genus = %q, want %q", s.Value, s.Genus, w)
		}
	}
}

func TestIsValidSpecies(t *testing.T) {
	if !cultivar.IsValidSpecies("Urochloa brizantha") {
		t.Error("Urochloa brizantha should be valid")
	}
	if cultivar.IsValidSpecies("Brachiaria brizantha") {
		t.Error("a synonym must not validate — only the accepted binomial is stored")
	}
	if cultivar.IsValidSpecies("") {
		t.Error("empty string is not a species; nil means absent")
	}
}
```

- [ ] **Step 3: Run it and watch it fail**

Run: `cd api && go test ./internal/cultivar/ -run TestSpecies -v`
Expected: FAIL, `undefined: cultivar.SpeciesList`

- [ ] **Step 4: Write the species list**

`api/internal/cultivar/species.go`. Value is the accepted binomial; label carries the trade synonym because Brazilian seed bags still print *Brachiaria* and *Panicum*:

```go
package cultivar

type Species struct {
	// Stored in cultivars.species. The accepted binomial, so the data does not
	// rot as taxonomy settles. Never shown to a user.
	Value string `json:"value"`
	// Displayed. Brazilian agro and the seed bag still say Brachiaria and
	// Panicum, so this is stated per entry rather than taken from Value's first
	// word — for the two renamed genera they differ, and a group header reading
	// "Urochloa" is a name no customer recognises.
	Genus string `json:"genus"`
	Label string `json:"label"`
}

// Fixed set, not a table: the list of Brazilian forage species is small and
// stable, and a CRUD screen for it is scope nobody asked for.
var SpeciesList = []Species{
	{"Urochloa brizantha", "Brachiaria", "Brachiaria brizantha"},
	{"Urochloa decumbens", "Brachiaria", "Brachiaria decumbens"},
	{"Urochloa humidicola", "Brachiaria", "Brachiaria humidicola"},
	{"Urochloa ruziziensis", "Brachiaria", "Brachiaria ruziziensis"},
	{"Urochloa hybrida", "Brachiaria", "Brachiaria híbrida"},
	{"Megathyrsus maximus", "Panicum", "Panicum maximum"},
	{"Andropogon gayanus", "Andropogon", "Andropogon gayanus"},
	{"Cenchrus ciliaris", "Cenchrus", "Capim-buffel"},
	{"Cenchrus purpureus", "Cenchrus", "Capim-elefante"},
	{"Paspalum atratum", "Paspalum", "Paspalum atratum"},
	{"Setaria sphacelata", "Setaria", "Setaria sphacelata"},
	{"Chloris gayana", "Chloris", "Capim-rhodes"},
	{"Stylosanthes guianensis", "Stylosanthes", "Estilosantes"},
	{"Arachis pintoi", "Arachis", "Amendoim forrageiro"},
	{"Cajanus cajan", "Cajanus", "Guandu"},
	{"Macroptilium atropurpureum", "Macroptilium", "Siratro"},
	{"Pueraria phaseoloides", "Pueraria", "Kudzu tropical"},
	{"Calopogonium mucunoides", "Calopogonium", "Calopogônio"},
	{"Neonotonia wightii", "Neonotonia", "Soja perene"},
}

var speciesByValue = func() map[string]Species {
	m := make(map[string]Species, len(SpeciesList))
	for _, s := range SpeciesList {
		m[s.Value] = s
	}
	return m
}()

func IsValidSpecies(v string) bool {
	_, ok := speciesByValue[v]
	return ok
}

// Returns the zero Species when v is unknown, so a row holding a value that was
// later removed from the list degrades to "unclassified" instead of panicking.
func LookupSpecies(v string) (Species, bool) {
	s, ok := speciesByValue[v]
	return s, ok
}
```

Deliberately excluded: *Cynodon* (Tifton 85 and Coastcross are vegetatively propagated — no seed, so no SPV) and the annual/winter/cover block, which is outside Sator's pasture scope.

- [ ] **Step 5: Run it and watch it pass**

Run: `cd api && go test ./internal/cultivar/ -run TestSpecies -v`
Expected: PASS

- [ ] **Step 6: Add the domain error**

In `api/internal/my_errors/errors.go`, beside the other cultivar errors:

```go
ErrInvalidSpecies = errors.New("species is not in the supported list")
```

Add `errors.Is(err, ErrInvalidSpecies)` to the **400 Bad Request** case in `HTTPStatus`. A new error without a `HTTPStatus` case silently becomes a 500.

- [ ] **Step 7: Thread the column through sqlc**

In `api/internal/db/queries/cultivars.sql`, add `species` to the column list of **every** query that selects or returns cultivar columns — `CreateCultivar`, `ListCultivars`, `GetCultivarWithDetailsByID`, `ListCultivarsWithDetails`, `GetCultivarByID`, `GetCultivarByName`, `UpdateCultivar`, `SearchCultivarsByName`. In the joined queries the column is `c.species`.

`CreateCultivar` takes a new `$5`; `UpdateCultivar` gains `species = COALESCE($5, species)`.

Then: `cd api && sqlc generate`

- [ ] **Step 8: Thread it through the domain layers**

- `model.go`: `CultivarModel` gains `Species *string`.
- `dto.go`: `CultivarResponse` gains three fields; `CultivarCreateRequest` and `CultivarUpdateRequest` each gain one:

```go
// Response — species is the stored binomial; the other two are resolved from
// SpeciesList at map time and never stored, so app/ can render the grouped
// select from the cultivar payload it already caches offline, with no second
// request and no DB_VERSION bump.
Species      *string `json:"species"`
SpeciesGenus *string `json:"species_genus"`
SpeciesLabel *string `json:"species_label"`

// Requests
Species *string `json:"species"`
```

- `mapper.go`: map `Species` in both directions following the file's existing pointer/`pgtype` conventions — read the neighbouring nullable fields rather than inventing a conversion. On the model→response direction, resolve the two display fields:

```go
if m.Species != nil {
	if s, ok := LookupSpecies(*m.Species); ok {
		resp.SpeciesGenus = &s.Genus
		resp.SpeciesLabel = &s.Label
	}
}
```
- `service.go`: in create and update, `if req.Species != nil && *req.Species != "" && !IsValidSpecies(*req.Species) { return ..., myerrors.ErrInvalidSpecies }`. An explicit empty string clears the field; `nil` on update means "unchanged", matching the existing `COALESCE` semantics.

- [ ] **Step 9: Add the list endpoint**

Handler in `api/internal/cultivar/handler.go`:

```go
func (h *CultivarHandler) ListSpecies(w http.ResponseWriter, r *http.Request) {
	_ = helpers.WriteJSON(w, http.StatusOK, SpeciesList)
}
```

Register in `routes.go` as `protected` — both a staff session (`admin/`) and a brand session (`app/`) need it:

```go
handle("GET  "+api+"/cultivars/species", protected(cultivarHandler.ListSpecies))
```

Registration order does not matter — Go 1.22's `ServeMux` prefers the more specific pattern, so the literal `/cultivars/species` wins over `/cultivars/{id}` regardless. Add a handler test asserting `GET /cultivars/species` returns the list rather than a "invalid id format" 400, so a future mux change cannot regress it silently.

- [ ] **Step 10: Test the service validation**

Add to `api/internal/cultivar/service_test.go`: creating with `species: "Urochloa brizantha"` succeeds; creating with `species: "Nonsense grass"` returns `myerrors.ErrInvalidSpecies`; creating with `species: nil` succeeds and stores `NULL`.

- [ ] **Step 11: Verify, bump, commit**

```bash
cd api && sqlc generate && cd .. && .claude/skills/run-sator/scripts/verify-api.sh
./bump-version.sh minor
```

Additive and nullable, so **no API major bump** — the route prefix does not change and no frontend redeploy is forced.

```bash
git add api/ VERSION app/VERSION admin/VERSION
git commit -m "feat(api): add a species field to cultivars"
```

---

### Task 9: `admin/` — set a cultivar's species and filter by genus

Item 6, admin. Depends on Task 8's endpoint and response field.

**Files:**
- Modify: `admin/src/features/cultivars/api/cultivars.ts`
- Modify: `admin/src/features/cultivars/context/{CultivarsContext.ts,CultivarsProvider.tsx}`
- Modify: `admin/src/features/cultivars/types/` — `CultivarResponse` gains `species: string | null`; `CultivarCreateRequest` / `CultivarUpdateRequest` gain `species?: string`
- Modify: `admin/src/features/cultivars/components/CultivarDialog.tsx`
- Modify: `admin/src/features/cultivars/components/CultivarsTable.tsx:39-44` (the filter) and ~line 126 (the search bar row)
- Modify: `admin/src/i18n/translations/{pt,en,es}.ts`
- Test: `admin/src/features/cultivars/components/CultivarsTable.test.tsx`, `CultivarDialog.test.tsx`

**Interfaces:**
- Consumes: `GET /cultivars/species`, `CultivarResponse.species` (Task 8)
- Produces: nothing consumed by later tasks

- [ ] **Step 1: Write the failing filter tests**

**`renderWithProviders` does not exist in this codebase — do not use it.** The
snippets below are pseudocode for *what to assert*, not for how to render.
`admin/`'s tests render the whole authenticated app and drive it: they
`vi.hoisted` + `vi.mock` the feature API barrels, then use `loginAs` /
`acceptLegalTerms` from `@/test/utils` and seed the mocked fetchers' resolved
values. Read the existing tests in the file you are editing and follow that
convention exactly; translate each assertion below into it.

```tsx
it('filters cultivars by the displayed trade genus, not the stored binomial', async () => {
  renderWithProviders(<CultivarsTable />, {
    cultivars: [
      { ...base, id: '1', name: 'Marandu', species: 'Urochloa brizantha', species_genus: 'Brachiaria' },
      { ...base, id: '2', name: 'Basilisk', species: 'Urochloa decumbens', species_genus: 'Brachiaria' },
      { ...base, id: '3', name: 'Mombaça', species: 'Megathyrsus maximus', species_genus: 'Panicum' },
    ],
  })

  // "Brachiaria", never "Urochloa" — the stored name is not a user-facing string.
  await userEvent.click(screen.getByRole('combobox', { name: /gênero/i }))
  expect(screen.queryByRole('option', { name: 'Urochloa' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('option', { name: 'Brachiaria' }))

  expect(screen.getByText('Marandu')).toBeInTheDocument()
  expect(screen.getByText('Basilisk')).toBeInTheDocument()
  expect(screen.queryByText('Mombaça')).not.toBeInTheDocument()
})

it('composes the genus filter with the search box', async () => {
  // ...same three cultivars...
  await userEvent.click(screen.getByRole('combobox', { name: /gênero/i }))
  await userEvent.click(screen.getByRole('option', { name: 'Brachiaria' }))
  await userEvent.type(screen.getByRole('searchbox'), 'Maran')

  expect(screen.getByText('Marandu')).toBeInTheDocument()
  expect(screen.queryByText('Basilisk')).not.toBeInTheDocument()
})

it('resets to page 1 when the genus filter changes', async () => {
  // ...more than PAGE_SIZE cultivars, navigate to page 2, change the filter...
  expect(screen.getByText(/página 1/i)).toBeInTheDocument()
})
```

- [ ] **Step 2: Run them and watch them fail**

Run: `cd admin && npx vitest run src/features/cultivars/`
Expected: FAIL — no genus combobox

- [ ] **Step 3: Fetch and expose the species list**

In `admin/src/features/cultivars/api/cultivars.ts`, beside the existing fetchers:

```ts
export async function getCultivarSpecies(): Promise<SpeciesOption[]> {
  return fetchWithRefresh<SpeciesOption[]>(`${ENDPOINT}/species`, "GET");
}
```

`SpeciesOption` goes in the feature's `types/`:

```ts
export type SpeciesOption = { value: string; genus: string; label: string }
```

Load it once in `CultivarsProvider` (`context/CultivarsProvider.tsx`) with a `useState` + one-shot `useEffect`, mirroring how the provider already loads `cultivars` at line 15, and add `species: SpeciesOption[]` to the context value at line 142 and to `CultivarsContext.ts`'s type. Never hardcode the list in the frontend — the API owns it, and a second copy is the same separately-maintained-literal hazard CLAUDE.md flags for SSE entity strings.

- [ ] **Step 4: Add the species select to `CultivarDialog`**

An optional select fed by the fetched list, mirroring the nullable column. An empty selection submits `species: ""`, which the API treats as "clear"; leaving an existing value untouched submits it unchanged.

- [ ] **Step 5: Add the genus filter to `CultivarsTable`**

```tsx
const [genus, setGenus] = useState("")

// The API states the display genus per species; never split the binomial here.
// Urochloa brizantha's genus is "Brachiaria", which no string operation on the
// stored value can produce.
const genusOptions = useMemo(() => {
    const set = new Set(species.map((s) => s.genus))
    return Array.from(set).sort((a, b) => a.localeCompare(b))
}, [species])

const filtered: CultivarResponse[] = cultivars.filter((c) => {
    const matchesSearch = c.name?.toLowerCase().includes(search.toLowerCase())
    const matchesGenus = !genus || c.species_genus === genus
    return matchesSearch && matchesGenus
})
```

Render it beside the existing `SearchBar` (~line 126) inside `<PageActions>`, with `onChange={(val) => { setGenus(val); setPage(1); }}` — matching the search box's page reset at line 129.

The filter is by **genus**, not binomial: a dropdown of 19 near-identical Latin binomials is unusable, and genus is what an admin thinks in.

- [ ] **Step 6: Show the species on the row**

Render `cultivar.species_label` as secondary text under the cultivar name, in `muted` at `textStyle="bodySm"`, matching how the users table renders an email under a name (`UsersTable.tsx:257`). `admin/` is the one place the accepted binomial is also worth showing — append `cultivar.species` in parentheses, since staff benefit from knowing the real name. `app/` never shows it.

- [ ] **Step 7: Add the locale keys**

`cultivars.genusFilterLabel` / `cultivars.genusFilterAll` / `cultivars.speciesLabel` in all three of `pt.ts`, `en.ts`, `es.ts`. Portuguese: `'Gênero'`, `'Todos os gêneros'`, `'Espécie'`.

- [ ] **Step 8: Run the tests and commit**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

```bash
git add admin/
git commit -m "feat(admin): set a cultivar's species and filter the table by genus"
```

---

### Task 10: `app/` — group the cultivar select by genus

Item 6, app. Depends on Task 8's `species` field.

**Files:**
- Modify: `app/src/components/common/FormSelect.tsx`
- Modify: `app/src/features/cultivars/context/CultivarsProvider.tsx:35`
- Modify: `app/src/features/cultivars/types/` — the cultivar type gains `species: string | null`, `species_genus: string | null`, `species_label: string | null`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Test: `app/src/features/cultivars/context/CultivarsProvider.test.tsx`, `app/src/components/common/FormSelect.test.tsx`

**Interfaces:**
- Consumes: `CultivarResponse.species_genus` (Task 8); `FormSelect`'s `loading` prop (Task 7)

No new fetch and no `DB_VERSION` bump: the display genus arrives on the cultivar payload `app/` already caches offline.
- Produces: `FormSelect` prop `groups?: { label: string; options: Option[] }[]`

- [ ] **Step 1: Write the failing grouping test**

```ts
it('groups cultivar options by the trade genus, alphabetically, unclassified last', () => {
  const groups = buildCultivarGroups([
    { id: '1', name: 'Mombaça', species_genus: 'Panicum' },
    { id: '2', name: 'Marandu', species_genus: 'Brachiaria' },
    { id: '3', name: 'Sem espécie', species_genus: null },
    { id: '4', name: 'Basilisk', species_genus: 'Brachiaria' },
  ], 'Outras')

  // Brachiaria and Panicum — the names the market uses. "Urochloa" and
  // "Megathyrsus" are stored but must never reach a customer's screen.
  expect(groups.map((g) => g.label)).toEqual(['Brachiaria', 'Panicum', 'Outras'])
  expect(groups[0].options.map((o) => o.label)).toEqual(['Basilisk', 'Marandu'])
})
```

`buildCultivarGroups` is a pure exported helper, not inline memo logic — it is the only piece here worth testing directly.

- [ ] **Step 2: Run it and watch it fail**

Run: `cd app && npx vitest run src/features/cultivars/`
Expected: FAIL, `buildCultivarGroups` is not exported

- [ ] **Step 3: Implement the helper and the memo**

```ts
export function buildCultivarGroups(
  cultivars: { id: string; name: string; species_genus: string | null }[],
  unclassifiedLabel: string,
): { label: string; options: { label: string; value: string }[] }[] {
  const byGenus = new Map<string, { label: string; value: string }[]>()
  for (const c of cultivars) {
    // Never split the binomial: the API states the trade genus because
    // Urochloa brizantha displays as "Brachiaria", which no string operation
    // on the stored value can produce.
    const key = c.species_genus || unclassifiedLabel
    const bucket = byGenus.get(key) ?? []
    bucket.push({ label: c.name, value: c.name })
    byGenus.set(key, bucket)
  }

  const groups = Array.from(byGenus, ([label, options]) => ({
    label,
    options: options.sort((a, b) => a.label.localeCompare(b.label)),
  }))

  return groups.sort((a, b) => {
    if (a.label === unclassifiedLabel) return 1
    if (b.label === unclassifiedLabel) return -1
    return a.label.localeCompare(b.label)
  })
}
```

The option `value` stays the cultivar **name**, not the id — `FormState.cultivarName` and `SPVCalculator`'s `cultivars.find(c => c.name === form.cultivarName)` (`SPVCalculator.tsx:54`) both key on the name today, and changing that is out of scope for this task.

Use it in `CultivarsProvider.tsx:35` and expose the result as `cultivarGroups` alongside the existing flat `cultivarOptions`, which other call sites may still use.

- [ ] **Step 4: Add `groups` to `FormSelect`**

Additive and mutually exclusive with `options`: when `groups` is set, render `Select.ItemGroup` + `Select.ItemGroupLabel` per group and the items inside; otherwise render exactly as today. The `createListCollection` call takes the flattened item list either way.

This must not regress the other three `FormSelect` call sites (two more in `SPVCalculator`, one in `FeedbackDialog`) — a flat `options` array renders unchanged.

`focusNextField`'s chain is unaffected: group labels are not focusable and do not match `FOCUSABLE_SELECTOR`.

- [ ] **Step 5: Add the locale key**

`calculator.cultivarGroupOther` — pt `'Outras'`, en `'Other'`, es `'Otras'`.

- [ ] **Step 6: Use it in `SPVCalculator`**

Change the cultivar `FormSelect` at `SPVCalculator.tsx:159-164` from `options={cultivarOptions}` to `groups={cultivarGroups}`.

- [ ] **Step 7: Run the tests and commit**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

```bash
git add app/
git commit -m "feat(app): group the cultivar select by genus"
```

---

### Task 11: Whole-branch verification in a real browser

jsdom has no media queries, no focus trap, and no animation lifecycle. Four of P4's defects were browser-only after every suite was green; that is this area's standing expectation, not a one-off.

**Files:**
- Modify: `CLAUDE.md` (CURRENT PROGRAM status block)
- Evidence: the task report

**Interfaces:**
- Consumes: every prior task
- Produces: the ruling on whether the batch is done

- [ ] **Step 1: Run every component's full CI-mirroring check**

```bash
.claude/skills/run-sator/scripts/verify-api.sh \
  && .claude/skills/run-sator/scripts/verify-frontend.sh app --full \
  && .claude/skills/run-sator/scripts/verify-frontend.sh admin --full
```

Expected: all PASS. Fix anything that fails before proceeding — do not proceed with a red suite.

- [ ] **Step 2: Drive the forced sign-out end to end**

One Bash call, start → drive → teardown. Two browser contexts against one stack:

1. Context A: sign into `app/` (`http://localhost:5173`) with a brand code belonging to partner P.
2. Context B: sign into `admin/` (`http://localhost:5174`) as the superuser and deactivate partner P.
3. Assert context A lands on `/sign-in` **without a manual reload**, and that the banner text is present in the DOM.
4. Assert a subsequent API call from context A's stale cookie returns 403 with `"code":"partner_inactive"`.
5. Reactivate P in context B and confirm a fresh sign-in in context A succeeds.

- [ ] **Step 3: Drive the BRS focus advance**

At 390px in `app/`: pick a BRS cultivar, wait 300ms, and assert `document.activeElement` is the **standard** select's trigger, and that the method select has `aria-expanded="false"`. The 100ms `focusNextField` delay is real timing that jsdom fakes.

- [ ] **Step 4: Check the partner status treatment**

`admin/` partners grid at 390px and 1440px, in both colour modes. Assert the chip's computed `background-color` differs between an active and an inactive partner by more than hue alone (compare the resolved values), and that the action row's computed opacity is `1` on an inactive card.

- [ ] **Step 5: Tear the stack down**

```bash
./run down
```

Non-negotiable and in the same call as the `up` — port 8080 gets squatted by a leaked API process otherwise.

- [ ] **Step 6: Update `CLAUDE.md`**

In the CURRENT PROGRAM block: record this batch as landed on `development`, note that P4.5 (the Material icon sweep) is next, and remove item 4 from the open-debt list if Task 1 closed it — or move it into the program's status text with its real root cause if it did not. Leave the `GeneratePDFDialog` → `PdfPreviewDialog` item in open debt with whatever Task 1 Step 2 observed appended.

- [ ] **Step 7: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: record the partner-status/species batch as landed"
```

---

## Notes for the executing controller

- **Task order is a dependency order, not a preference.** Tasks 2 → 3 → 4 are a chain (error code → middleware → frontend branch); Task 8 → 9 and 8 → 10 likewise. Tasks 5, 6, 7 are independent of everything and can run whenever.
- **Task 1 can return `BLOCKED` by design.** If the feedback dialog reproduces, insert a fix task with the newly-found root cause before continuing; do not let a subagent patch the symptom.
- **Model selection:** Tasks 2, 5, 7 are single-concern and largely transcribed here — cheapest tier. Tasks 3, 4, 8 involve multi-file integration and auth reasoning — standard tier or above. Tasks 1 and 11 are browser-driving and judgment — standard tier, and the final whole-branch review goes to the most capable model available.
