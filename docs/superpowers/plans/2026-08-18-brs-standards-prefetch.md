# BRS Standards Prefetch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A licensed brand never fetches BRS standards, an unlicensed one has them cached before the user selects a cultivar, and licence changes reach live sessions.

**Architecture:** `can_sell_brs` joins the brand auth surface so the client can branch locally. A new provider owns both standards lists and prefetches them at boot from IndexedDB. A payload-free `session_refresh` SSE control frame — modelled on the existing `session_revoked` — replaces the `partner_brands` event the client can never receive.

**Tech Stack:** Go 1.x (`api/`, pgx + sqlc + hand-wired services), React 19 + TypeScript + Vite + Chakra 3.36.1 (`app/`), IndexedDB, vitest + Testing Library, `go test`.

**Spec:** `docs/superpowers/specs/2026-08-18-brs-standards-prefetch-design.md`

## Global Constraints

- Comments: one line, two max. Why, not how. No `TODO` in delivered work.
- Never merge to `main`, never push, never `--force`. Commit only the exact paths each task names — other agents share this working tree; a foreign staged file means stop and report.
- Product text is Portuguese; code, comments and docs are English.
- Typecheck `app/` with `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`. Bare `npx tsc --noEmit` reports success while checking nothing.
- Never hand-edit `api/internal/db/sqlc/`. No task here needs `sqlc generate`: every column used already exists on the generated rows.
- `app/` theme rules: roles from `theme/semantic.ts`, `textStyle` names, role radii. No task here adds styled markup, so `npm run check:tokens` should be unaffected.
- Version bump lands with the change, in the final task: `./bump-version.sh minor`. Additive field plus additive control frame — not breaking, no route-prefix change.
- Run tests red first and read *why* they failed before implementing.

---

### Task 1: `can_sell_brs` on the brand auth surface

The flag exists on both sqlc rows already (`GetPartnerBrandByCodeRow`, `GetPartnerBrandByIDRow` both have `CanSellBrs bool`). This is a mapper change only — no migration, no `sqlc generate`.

**Files:**
- Modify: `api/internal/partner_brands/auth/model.go`
- Modify: `api/internal/partner_brands/auth/dto.go:15-23`
- Modify: `api/internal/partner_brands/auth/mapper.go`
- Test: `api/internal/partner_brands/auth/mapper_test.go` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: `AuthBrandModel.CanSellBrs bool`; `AuthBrandResponse.CanSellBrs bool` serialised as `can_sell_brs`. Reaches `POST /auth/brand/login` and `GET /auth/brand/me`, both of which already call `ToAuthBrandResponse`.

- [ ] **Step 1: Write the failing test**

Create `api/internal/partner_brands/auth/mapper_test.go`:

```go
package partnerauth

import (
	"testing"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
)

// The app branches on this flag to decide whether to fetch BRS standards at all,
// so losing it in a mapper would silently restore the extra round trip.
func TestCanSellBrsSurvivesTheLoginMapper(t *testing.T) {
	row := sqlc.GetPartnerBrandByCodeRow{ID: uuid.New(), PartnerID: uuid.New(), LogoImageID: uuid.New(), CanSellBrs: true}

	got := ToAuthBrandResponse(FromGetPartnerBrandByCodeRowToAuthBrandModel(row))

	if !got.CanSellBrs {
		t.Fatal("can_sell_brs was dropped between the login row and the response")
	}
}

func TestCanSellBrsSurvivesTheSessionMapper(t *testing.T) {
	row := sqlc.GetPartnerBrandByIDRow{ID: uuid.New(), PartnerID: uuid.New(), LogoImageID: uuid.New(), CanSellBrs: false}

	got := ToAuthBrandResponse(FromGetPartnerBrandByIDRowToAuthBrandModel(row))

	if got.CanSellBrs {
		t.Fatal("can_sell_brs was invented between the session row and the response")
	}
}
```

- [ ] **Step 2: Run the test and confirm it fails for the right reason**

```bash
cd api && go test ./internal/partner_brands/auth/ -run CanSellBrs -v
```

Expected: compile failure — `got.CanSellBrs undefined (type AuthBrandResponse has no field or method CanSellBrs)`. A failure for any other reason means the row fields were misnamed; fix the test, not the source.

- [ ] **Step 3: Add the field to the model**

In `api/internal/partner_brands/auth/model.go`, inside `AuthBrandModel`, after `Code string`:

```go
	CanSellBrs  bool
```

- [ ] **Step 4: Add the field to the DTO**

In `api/internal/partner_brands/auth/dto.go`, inside `AuthBrandResponse`, after the `Code` field:

```go
	CanSellBrs  bool                        `json:"can_sell_brs"`
```

- [ ] **Step 5: Carry it through all three mappers**

In `api/internal/partner_brands/auth/mapper.go` add `CanSellBrs: b.CanSellBrs,` to `ToAuthBrandResponse`, and `CanSellBrs: row.CanSellBrs,` to both `FromGetPartnerBrandByCodeRowToAuthBrandModel` and `FromGetPartnerBrandByIDRowToAuthBrandModel`.

- [ ] **Step 6: Assert the field over the wire**

The mapper test cannot prove the field survives JSON encoding on the real route. Extend `TestAuth_BrandLoginAndMe` in `api/internal/server/integration_test.go:400`, which already logs a brand in and reads `/auth/brand/me`. Widen the existing `mustField` struct and add the assertion:

```go
	me := mustField[struct {
		ID         string `json:"id"`
		CanSellBrs bool   `json:"can_sell_brs"`
	}](t, body.Data)
	if me.ID != brand.ID {
		t.Fatalf("expected brand identity %s, got %s", brand.ID, me.ID)
	}
	// app/ branches on this to decide whether to fetch BRS standards at all.
	if me.CanSellBrs {
		t.Fatal("a brand created without the BRS licence reported can_sell_brs true")
	}
```

- [ ] **Step 7: Run the tests and the formatter**

```bash
cd api && go test ./internal/partner_brands/... && go test -tags=integration ./internal/server/ -run TestAuth_BrandLoginAndMe -v && go vet ./... && gofmt -l .
```

Expected: PASS, no vet output, `gofmt -l .` prints nothing. The integration suite needs Postgres — bring it up with the `run-sator` skill first. If it cannot run in this environment, say so in the task report rather than skipping it silently.

- [ ] **Step 8: Commit**

```bash
git add api/internal/partner_brands/auth/model.go api/internal/partner_brands/auth/dto.go api/internal/partner_brands/auth/mapper.go api/internal/partner_brands/auth/mapper_test.go api/internal/server/integration_test.go
git commit -m "feat(api): expose can_sell_brs on the brand auth response"
```

---

### Task 2: `session_refresh` control frame in the SSE service

Mirrors `RevokeSessions` exactly. Read `api/internal/sse/service.go:162-174` and `api/internal/sse/revocation_test.go` first — this task copies both shapes deliberately.

**Files:**
- Modify: `api/internal/sse/service.go` (the `client` struct, `RegisterClient`'s select loop, two new methods)
- Test: `api/internal/sse/refresh_test.go` (create)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `func (s *EventService) RefreshSessions(subjectType, subjectID string)` — signals one subject's live streams.
  - `func (s *EventService) RefreshAllSessions(subjectType string)` — signals every live stream of that subject type.
  - Wire frame: `event: session_refresh\ndata: {}\n\n`, unnumbered, never persisted, never replayed.
  - `client` gains `refresh chan struct{}` of capacity 1.

- [ ] **Step 1: Write the failing test**

Create `api/internal/sse/refresh_test.go`. Note `newTestService` and `addTestClient` already exist in `revocation_test.go` in this same package — `addTestClient` must be extended in step 3 to build the new channel, so do not redeclare either helper here.

```go
package sse

import (
	"testing"

	partnerauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands/auth"
)

func wasRefreshed(c *client) bool {
	select {
	case <-c.refresh:
		return true
	default:
		return false
	}
}

// A brand session must learn its own licence flipped without the server ever
// telling it that some other brand was edited.
func TestRefreshSessionsReachesOnlyTheNamedBrand(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")
	sibling := s.addTestClient(partnerauth.SubjectType, "brand-2")

	s.RefreshSessions(partnerauth.SubjectType, "brand-1")

	if !wasRefreshed(target) {
		t.Fatal("expected the named brand's session to be signalled")
	}
	if wasRefreshed(sibling) {
		t.Fatal("an unrelated brand was signalled")
	}
}

// Moving the default BRS holder changes which standards every unlicensed brand
// should see, so that one is a fan-out — but still only to brand sessions.
func TestRefreshAllSessionsReachesEveryBrandAndNoStaffSession(t *testing.T) {
	s := newTestService()
	first := s.addTestClient(partnerauth.SubjectType, "brand-1")
	second := s.addTestClient(partnerauth.SubjectType, "brand-2")
	staff := s.addTestClient("user", "user-1")

	s.RefreshAllSessions(partnerauth.SubjectType)

	if !wasRefreshed(first) || !wasRefreshed(second) {
		t.Fatal("expected every brand session to be signalled")
	}
	if wasRefreshed(staff) {
		t.Fatal("a staff session was signalled")
	}
}

// Two refreshes in a row must not block the caller on a full channel.
func TestRefreshSessionsIsIdempotentWhileUndelivered(t *testing.T) {
	s := newTestService()
	target := s.addTestClient(partnerauth.SubjectType, "brand-1")

	s.RefreshSessions(partnerauth.SubjectType, "brand-1")
	s.RefreshSessions(partnerauth.SubjectType, "brand-1")

	if !wasRefreshed(target) {
		t.Fatal("expected a signal")
	}
	if wasRefreshed(target) {
		t.Fatal("expected exactly one queued signal")
	}
}
```

- [ ] **Step 2: Run the test and confirm it fails for the right reason**

```bash
cd api && go test ./internal/sse/ -run Refresh -v
```

Expected: compile failure — `c.refresh undefined` and `s.RefreshSessions undefined`.

- [ ] **Step 3: Add the channel**

In `api/internal/sse/service.go`, add to the `client` struct after `revoked`:

```go
	// Capacity 1 for the same reason as revoked: a queued signal already says
	// everything a second one would.
	refresh chan struct{}
```

In `RegisterClient`, where the client is constructed, add `refresh: make(chan struct{}, 1),`. In `revocation_test.go`'s `addTestClient`, add the same line so both suites build.

- [ ] **Step 4: Emit the frame**

In `RegisterClient`'s `select` loop, add a case beside `case <-c.revoked:`. It does **not** return — unlike revocation, the stream stays open:

```go
		case <-c.refresh:
			// Unnumbered like the revoke frame: nothing to catch up on later, just
			// an order to refetch the session's own brand and its BRS standards.
			fmt.Fprintf(w, "event: session_refresh\ndata: {}\n\n")
			flusher.Flush()
```

- [ ] **Step 5: Add the two methods**

After `RevokeSessions` in `api/internal/sse/service.go`:

```go
// Tells one subject's live streams to refetch their own session data. Used when a
// brand's row changes under it — a licence flip, a rename, a new logo.
func (s *EventService) RefreshSessions(subjectType, subjectID string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType || c.subjectID != subjectID {
			continue
		}
		select {
		case c.refresh <- struct{}{}:
		default:
		}
	}
}

// The default BRS brand is the fallback for every brand that cannot sell BRS, so
// moving it invalidates data held by all of them, not just the edited brand.
func (s *EventService) RefreshAllSessions(subjectType string) {
	for _, c := range s.snapshotClients() {
		if c.subjectType != subjectType {
			continue
		}
		select {
		case c.refresh <- struct{}{}:
		default:
		}
	}
}
```

- [ ] **Step 6: Run the whole SSE suite**

```bash
cd api && go test ./internal/sse/ -v && go vet ./... && gofmt -l .
```

Expected: every test PASS, including the pre-existing revocation and visibility tests. `brandVisibleEntities` is deliberately unchanged — if you were tempted to add `partner_brands` to it, re-read the spec's section 2.

- [ ] **Step 7: Commit**

```bash
git add api/internal/sse/service.go api/internal/sse/refresh_test.go api/internal/sse/revocation_test.go
git commit -m "feat(api): add a session_refresh SSE control frame"
```

---

### Task 3: Fire the frames from `UpdatePartnerBrand`

Everything past `s.db.Begin` is only testable through the `integration`-tagged harness, so the decision is extracted into a pure helper and unit-tested there — the same shape as `shouldRevokeOnCodeChange` / `revocation_policy_test.go`.

**Files:**
- Modify: `api/internal/partner_brands/service.go:128-133` (add helper), `:260-267` (call sites, after `tx.Commit`)
- Test: `api/internal/partner_brands/refresh_policy_test.go` (create)

**Interfaces:**
- Consumes: `sse.EventService.RefreshSessions`, `sse.EventService.RefreshAllSessions` from Task 2.
- Produces: `func defaultBrsHolderMoved(req PartnerBrandUpdateRequest) bool`.

- [ ] **Step 1: Write the failing test**

Create `api/internal/partner_brands/refresh_policy_test.go`. `ptr` and `boolPtr` already exist in this package's tests — do not redeclare them.

```go
package partnerbrands

import "testing"

func TestDefaultBrsHolderMoved(t *testing.T) {
	cases := []struct {
		name string
		req  PartnerBrandUpdateRequest
		want bool
	}{
		{
			name: "a request that never mentions the default flag moved nothing",
			req:  PartnerBrandUpdateRequest{Name: ptr("Renamed")},
			want: false,
		},
		{
			name: "clearing the flag does not hand it to anyone, so no fan-out",
			req:  PartnerBrandUpdateRequest{IsDefaultBrsBrand: boolPtr(false)},
			want: false,
		},
		{
			name: "claiming the flag strips the previous holder, which every brand must hear",
			req:  PartnerBrandUpdateRequest{IsDefaultBrsBrand: boolPtr(true)},
			want: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := defaultBrsHolderMoved(tc.req); got != tc.want {
				t.Fatalf("defaultBrsHolderMoved = %v, want %v", got, tc.want)
			}
		})
	}
}
```

- [ ] **Step 2: Run the test and confirm it fails for the right reason**

```bash
cd api && go test ./internal/partner_brands/ -run DefaultBrsHolderMoved -v
```

Expected: compile failure — `undefined: defaultBrsHolderMoved`.

- [ ] **Step 3: Add the helper**

In `api/internal/partner_brands/service.go`, directly below `shouldRevokeOnCodeChange`:

```go
// Only claiming the flag moves it: ClearDefaultBrsBrand runs on that branch alone,
// so that is the only edit that changes which brand every other one falls back to.
func defaultBrsHolderMoved(req PartnerBrandUpdateRequest) bool {
	return req.IsDefaultBrsBrand != nil && *req.IsDefaultBrsBrand
}
```

- [ ] **Step 4: Call the frames after the commit**

In `UpdatePartnerBrand`, in the post-commit block that already holds `s.e.Broadcast(event)` and the conditional `s.e.RevokeSessions(...)`, append:

```go
	// After the commit, next to the revoke for the same reason: a signalled client
	// refetches, and must not race a transaction that could still roll back. A
	// revoked session ignores this — it is already navigating to sign-in.
	s.e.RefreshSessions(genericauth.PartnerBrandSubjectType, brandID.String())
	if defaultBrsHolderMoved(req) {
		s.e.RefreshAllSessions(genericauth.PartnerBrandSubjectType)
	}
```

- [ ] **Step 5: Run the package suite and the build**

```bash
cd api && go test ./internal/partner_brands/... && go build ./... && go vet ./... && gofmt -l .
```

Expected: PASS, clean build, no vet or gofmt output.

- [ ] **Step 6: Commit**

```bash
git add api/internal/partner_brands/service.go api/internal/partner_brands/refresh_policy_test.go
git commit -m "feat(api): signal brand sessions when a brand or the BRS default changes"
```

---

### Task 4: `refreshAt` on the events context

**Files:**
- Modify: `app/src/features/events/context/EventsContext.ts`
- Modify: `app/src/features/events/context/EventsProvider.tsx:60-64` (beside the `session_revoked` listener)
- Modify: `app/src/test/utils.tsx:44` (the static `EventsContext.Provider` value and the `events` parameter type)
- Test: `app/src/features/events/context/EventsProvider.test.tsx` (create)

**Interfaces:**
- Consumes: the `session_refresh` frame from Task 2.
- Produces: `EventsContextValue.refreshAt: number` — a counter bumped on every frame, default `0`. Consumers must treat a change in value as the signal, never truthiness, or a second refresh after the first would be invisible.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/events/context/EventsProvider.test.tsx`:

```tsx
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { EventsProvider } from './EventsProvider'
import { useEvents } from './EventsContext'

// jsdom has no EventSource; this stub records the instance so a test can fire a
// named frame at it the way the server would.
class FakeEventSource {
    static last: FakeEventSource | null = null
    listeners: Record<string, ((e: MessageEvent) => void)[]> = {}
    onmessage: ((e: MessageEvent) => void) | null = null
    onerror: (() => void) | null = null
    close = vi.fn()
    constructor(public url: string) { FakeEventSource.last = this }
    addEventListener(type: string, fn: (e: MessageEvent) => void) {
        (this.listeners[type] ||= []).push(fn)
    }
    emit(type: string) {
        this.listeners[type]?.forEach((fn) => fn(new MessageEvent(type, { data: '{}' })))
    }
}

vi.mock('@/features/events/storage', () => ({
    saveLastEvent: vi.fn(),
    getLastEventID: vi.fn().mockResolvedValue(null),
}))

function Probe() {
    const { refreshAt } = useEvents()
    return <span data-testid="refresh">{refreshAt}</span>
}

beforeEach(() => {
    FakeEventSource.last = null
    vi.stubGlobal('EventSource', FakeEventSource)
})

describe('EventsProvider session_refresh', () => {
    it('starts at zero and bumps refreshAt on every frame', async () => {
        const { getByTestId } = render(<EventsProvider><Probe /></EventsProvider>)
        await waitFor(() => expect(FakeEventSource.last).not.toBeNull())
        expect(getByTestId('refresh').textContent).toBe('0')

        FakeEventSource.last!.emit('session_refresh')
        await waitFor(() => expect(getByTestId('refresh').textContent).not.toBe('0'))
        const first = getByTestId('refresh').textContent

        // A counter, not a boolean: the second flip must still be observable.
        FakeEventSource.last!.emit('session_refresh')
        await waitFor(() => expect(getByTestId('refresh').textContent).not.toBe(first))
    })
})
```

- [ ] **Step 2: Run the test and confirm it fails for the right reason**

```bash
cd app && npm test -- src/features/events/context/EventsProvider.test.tsx
```

Expected: TypeScript/runtime failure on `refreshAt` not existing on the context value. If it instead fails because the import path of `saveLastEvent` / `getLastEventID` is wrong, check `app/src/features/events/storage/` and fix the mock path.

- [ ] **Step 3: Extend the context type**

In `app/src/features/events/context/EventsContext.ts`, add to `EventsContextValue` and to the `createContext` default:

```ts
  // Bumped when the server tells this session its own data changed. A counter for
  // the same reason revokedAt is one: the second signal must not look like no
  // signal.
  refreshAt: number;
```

with `refreshAt: 0` in the default value object.

- [ ] **Step 4: Bump it in the provider**

In `app/src/features/events/context/EventsProvider.tsx`, add `const [refreshAt, setRefreshAt] = useState(0)` beside `revokedAt`, register the listener next to the `session_revoked` one:

```tsx
                // Not a change to catch up on: an order to refetch this session's
                // own brand and the BRS standards derived from it.
                es.addEventListener("session_refresh", () => {
                    setRefreshAt(Date.now());
                });
```

and add `refreshAt` to the context value object.

- [ ] **Step 5: Update the shared test harness**

In `app/src/test/utils.tsx`, extend the `events` parameter type to `Partial<{ lastEvent: null; error: null; revokedAt: number; refreshAt: number }>` and the provider value to `{ lastEvent: null, error: null, revokedAt: 0, refreshAt: 0, ...events }`.

- [ ] **Step 6: Run tests and typecheck**

```bash
cd app && npm test -- src/features/events && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json
```

Expected: PASS and a clean typecheck.

- [ ] **Step 7: Commit**

```bash
git add app/src/features/events/context/EventsContext.ts app/src/features/events/context/EventsProvider.tsx app/src/features/events/context/EventsProvider.test.tsx app/src/test/utils.tsx
git commit -m "feat(app): surface the session_refresh frame as refreshAt"
```

---

### Task 5: Keep the cached brand fresh

`getMe` is currently dead code in `app/` — the brand is written at login and never updated. That is what would ossify the new licence flag.

**Files:**
- Modify: `app/src/features/partners/types/partnerBrands.ts:3-11`
- Modify: `app/src/features/brs/api.ts` (add a cache eviction)
- Modify: `app/src/features/auth/context/AuthProvider.tsx:59-66` (clearSession), plus one new effect
- Test: `app/src/features/auth/context/AuthProvider.test.tsx` (extend)

**Interfaces:**
- Consumes: `refreshAt` from Task 4; `can_sell_brs` from Task 1.
- Produces:
  - `AuthBrandResponse.can_sell_brs: boolean` — **required**, not optional. No back-compat shim: this app has never been deployed to production, and a brand cached under the old shape is replaced by the boot refresh or by signing in again.
  - `deleteCachedBrsBrand(): Promise<void>` exported from `@/features/brs`.

- [ ] **Step 1: Write the failing test**

Append to `app/src/features/auth/context/AuthProvider.test.tsx`, following the mocking style already at the top of that file — add a `getMeMock` to the existing `vi.hoisted` block and mock `@/features/auth/api` alongside the mocks already there:

```tsx
describe('AuthProvider session refresh', () => {
    it('refreshes the cached brand on boot, so a licence flip cannot ossify at login', async () => {
        acceptLegalTerms()
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            id: 'brand-1', partner_id: 'partner-1', logo_image_id: 'logo-1',
            name: 'Cached', code: '1234', created_at: '', can_sell_brs: false,
        } satisfies AuthBrandResponse))
        getMeMock.mockResolvedValue({
            id: 'brand-1', partner_id: 'partner-1', logo_image_id: 'logo-1',
            name: 'Cached', code: '1234', created_at: '', can_sell_brs: true,
        })

        renderApp('/')

        await waitFor(() => expect(getMeMock).toHaveBeenCalledTimes(1))
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).can_sell_brs).toBe(true),
        )
    })
})
```

- [ ] **Step 2: Run it and confirm it fails for the right reason**

```bash
cd app && npm test -- src/features/auth/context/AuthProvider.test.tsx
```

Expected: FAIL — `getMeMock` never called. Not a crash from the mock wiring; if it crashes, fix the mock factory before continuing.

- [ ] **Step 3: Make the flag part of the brand type**

In `app/src/features/partners/types/partnerBrands.ts`, inside `AuthBrandResponse`, after `code`:

```ts
    can_sell_brs: boolean;
```

- [ ] **Step 4: Add the BRS brand cache eviction**

In `app/src/features/brs/api.ts`, beside the existing cache helpers:

```ts
// The resolved BRS brand depends on the session's licence, so it dies with the
// session and with any signal that the licence moved.
export async function deleteCachedBrsBrand(): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
```

- [ ] **Step 5: Refresh the brand on boot and on every frame**

In `app/src/features/auth/context/AuthProvider.tsx`, import `getMe` from `@/features/auth`, `deleteCachedBrsBrand` from `@/features/brs`, and read `refreshAt` from `useEvents()`. Add `void deleteCachedBrsBrand();` to `clearSession` beside the two existing cache clears, then add:

```tsx
    // getMe is the only thing that updates a brand cached at login: the licence
    // flag, the name and the logo would otherwise be frozen for the session's life.
    useEffect(() => {
        if (!brand?.id) return;
        let isMounted = true;
        void (async () => {
            try {
                const fresh = await getMe();
                if (!isMounted || !fresh) return;
                // The resolved BRS brand is a function of the licence, so a flip
                // makes the cached copy answer for the wrong brand.
                if (fresh.can_sell_brs !== brand.can_sell_brs) void deleteCachedBrsBrand();
                setBrand(fresh);
            } catch (err) {
                // Offline is the common case here; the cached brand stays usable.
                console.warn("[AuthProvider] Brand refresh failed:", err);
            }
        })();
        return () => { isMounted = false; };
    }, [brand?.id, refreshAt]);
```

Place it below the partner-sync effect. `setBrand` is a stable module-level closure over `setBrandState`, not a `useCallback`; leaving it out of the dependency array matches how the file already treats it — if lint objects, wrap `setBrand` in `useCallback` rather than suppressing the rule.

- [ ] **Step 6: Run the tests, lint and typecheck**

```bash
cd app && npm test -- src/features/auth && npm run lint && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json
```

Expected: PASS. The typecheck will now flag every literal `AuthBrandResponse` in tests that lacks `can_sell_brs` — add the field to each rather than making it optional.

- [ ] **Step 7: Commit**

```bash
git add app/src/features/partners/types/partnerBrands.ts app/src/features/brs/api.ts app/src/features/auth/context/AuthProvider.tsx app/src/features/auth/context/AuthProvider.test.tsx
git commit -m "feat(app): refresh the cached brand on boot and on session_refresh"
```

---

### Task 6: Split `brsApi` along the cache seam

Today `getBrsStandards` is network-first and hides its own cache fallback. The provider in Task 7 needs to read cache and sync separately — the same seam `useStandards` already uses for the plain standards.

**Files:**
- Modify: `app/src/features/standards/brsApi.ts:36-66`
- Test: `app/src/features/standards/brsApi.test.ts` (extend)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `getCachedBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]>` — now **exported**. Brand mismatch returns `[]`.
  - `getBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]>` — network only. Stamps and overwrites the store on success. `404 → []`. Throws on failure, including `SessionExpiredError`; the caller decides whether to fall back to cache.

- [ ] **Step 1: Write the failing test**

Add to `app/src/features/standards/brsApi.test.ts`, following the fetch-stubbing style already in that file:

```ts
it('exposes the cached rows so a caller can render before the network answers', async () => {
    await expect(getCachedBrsStandards('brand-1')).resolves.toEqual([])
})

// The caller holds the cached list already; swallowing the failure here would
// make an offline sync indistinguishable from a brand with no standards.
it('propagates a network failure instead of silently answering from cache', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'))

    await expect(getBrsStandards('brand-1')).rejects.toThrow()
})
```

- [ ] **Step 2: Run it and confirm it fails for the right reason**

```bash
cd app && npm test -- src/features/standards/brsApi.test.ts
```

Expected: FAIL — `getCachedBrsStandards` is not exported, and the second test fails because the current implementation returns the cache instead of throwing.

- [ ] **Step 3: Export the cache reader**

In `app/src/features/standards/brsApi.ts`, change `async function getCachedBrsStandards` to `export async function getCachedBrsStandards`, and update its comment to say the caller decides what a miss means.

- [ ] **Step 4: Make the fetch network-only**

Replace the body of `getBrsStandards` with:

```ts
// Network only: the caller already holds the cached list and is the one that knows
// whether falling back to it is right. The licence a copy was resolved under can
// change, which is what the session_refresh frame exists to announce.
export async function getBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]> {
  const res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  // No default BRS brand configured: an empty dropdown that falls through to
  // the "Other" custom-PMS option, not an error state.
  if (res.status === 404) return [];
  const standards = await parseResponse<StandardWithPms[]>(res, "Failed to fetch BRS standards");
  await cacheBrsStandards(standards, sessionBrandId);
  return standards;
}
```

The `SessionExpiredError` import stays in use via `withRefresh`'s throw path; if lint reports it unused, delete only that import.

- [ ] **Step 5: Run the suite and typecheck**

```bash
cd app && npm test -- src/features/standards && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json
```

Expected: PASS. Any existing test asserting the old offline-fallback behaviour of `getBrsStandards` must be rewritten to assert the throw — that behaviour moves to the provider in Task 7, it is not being dropped.

- [ ] **Step 6: Commit**

```bash
git add app/src/features/standards/brsApi.ts app/src/features/standards/brsApi.test.ts
git commit -m "refactor(app): split the BRS standards cache read from the fetch"
```

---

### Task 7: `StandardsProvider` owns both lists

**Files:**
- Create: `app/src/features/standards/context/StandardsContext.ts`
- Create: `app/src/features/standards/context/StandardsProvider.tsx`
- Modify: `app/src/features/standards/useStandards.ts` (becomes a consumer)
- Modify: `app/src/features/standards/index.ts` (export the context and provider)
- Modify: `app/src/main.tsx` (mount between `AuthProvider` and `CultivarsProvider`)
- Modify: `app/src/test/utils.tsx` (`renderApp` mirrors the `main.tsx` tree)
- Test: `app/src/features/standards/context/StandardsProvider.test.tsx` (create)

**Interfaces:**
- Consumes: `getStandards` (`../api`); `getAllStandards`, `saveStandards`, `deleteAllStandards` (`../storage`); `getBrsStandards`, `getCachedBrsStandards` from Task 6; `refreshAt` from Task 4; `brand.can_sell_brs` from Task 5.
- Produces: `useStandards()` returning

```ts
{
  standards: StandardWithPms[];
  isLoading: boolean;
  error: Error | string | null;
  refetch: () => Promise<void>;
  brsStandards: StandardWithPms[];
  brsStandardsLoading: boolean;
  brsStandardsError: Error | string | null;
}
```

  The first four keep today's names and types, so `CultivarList.tsx:22` needs no edit.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/standards/context/StandardsProvider.test.tsx`:

```tsx
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { StandardsProvider } from './StandardsProvider'
import { useStandards } from '../useStandards'

const { authState, eventsState, getStandardsMock, getBrsStandardsMock } = vi.hoisted(() => ({
    authState: { brand: null as { id: string; can_sell_brs: boolean } | null },
    eventsState: { lastEvent: null, error: null, revokedAt: 0, refreshAt: 0 },
    getStandardsMock: vi.fn(),
    getBrsStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({ useAuth: () => authState }))
vi.mock('@/features/events', () => ({ useEvents: () => eventsState }))
vi.mock('../api', () => ({ getStandards: getStandardsMock }))
vi.mock('../brsApi', () => ({
    getBrsStandards: getBrsStandardsMock,
    getCachedBrsStandards: vi.fn().mockResolvedValue([]),
}))

function Probe() {
    const { standards, brsStandards } = useStandards()
    return <span data-testid="counts">{standards.length}:{brsStandards.length}</span>
}

const renderProvider = () => render(<StandardsProvider><Probe /></StandardsProvider>)

beforeEach(() => {
    getStandardsMock.mockReset().mockResolvedValue([{ id: 's1', name: 'Podium', pms: {} }])
    getBrsStandardsMock.mockReset().mockResolvedValue([{ id: 'b1', name: 'Ponto Alto', pms: {} }])
    eventsState.refreshAt = 0
})

describe('StandardsProvider', () => {
    // The endpoint resolves to the session brand itself for a licensed brand, so the
    // request would return rows the plain standards store already holds.
    it('never fetches BRS standards for a brand that can sell BRS', async () => {
        authState.brand = { id: 'brand-1', can_sell_brs: true }

        const { getByTestId } = renderProvider()

        await waitFor(() => expect(getByTestId('counts').textContent).toBe('1:0'))
        expect(getBrsStandardsMock).not.toHaveBeenCalled()
    })

    it('prefetches BRS standards at boot for a brand that cannot', async () => {
        authState.brand = { id: 'brand-2', can_sell_brs: false }

        const { getByTestId } = renderProvider()

        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(getByTestId('counts').textContent).toBe('1:1'))
    })

    // No cultivar is selected here: the point is that the list is already warm when
    // the user finally picks one.
    it('resyncs the BRS list on a session_refresh, because the licence may have moved', async () => {
        authState.brand = { id: 'brand-2', can_sell_brs: false }
        const { rerender } = renderProvider()
        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(1))

        eventsState.refreshAt = 1
        rerender(<StandardsProvider><Probe /></StandardsProvider>)

        await waitFor(() => expect(getBrsStandardsMock).toHaveBeenCalledTimes(2))
    })
})
```

- [ ] **Step 2: Run it and confirm it fails for the right reason**

```bash
cd app && npm test -- src/features/standards/context/StandardsProvider.test.tsx
```

Expected: FAIL — module `./StandardsProvider` not found.

- [ ] **Step 3: Create the context**

`app/src/features/standards/context/StandardsContext.ts`:

```ts
import { createContext, useContext } from "react";
import type { StandardWithPms } from "@/features/standards";

export interface StandardsContextValue {
  standards: StandardWithPms[];
  isLoading: boolean;
  error: Error | string | null;
  refetch: () => Promise<void>;
  // Empty and never fetched for a brand that can sell BRS: its own standards are
  // already the right answer.
  brsStandards: StandardWithPms[];
  brsStandardsLoading: boolean;
  brsStandardsError: Error | string | null;
}

export const StandardsContext = createContext<StandardsContextValue>({
  standards: [],
  isLoading: true,
  error: null,
  refetch: async () => {},
  brsStandards: [],
  brsStandardsLoading: false,
  brsStandardsError: null,
});

export const useStandardsContext = () => useContext(StandardsContext);
```

- [ ] **Step 4: Create the provider**

`app/src/features/standards/context/StandardsProvider.tsx`. Move the body of today's `useStandards` in verbatim for the own-standards leg — its cache-hit reporting and error handling are load-bearing and tested — then add the BRS leg beside it:

```tsx
import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import { getStandards } from "../api";
import { getBrsStandards, getCachedBrsStandards } from "../brsApi";
import { getAllStandards, saveStandards, deleteAllStandards } from "../storage";
import type { StandardWithPms } from "../types";
import { StandardsContext } from "./StandardsContext";

export function StandardsProvider({ children }: { children: ReactNode }) {
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? "";
  // A licensed brand resolves to itself server-side, so its own standards are the
  // BRS standards — fetching them again is a round trip for identical rows.
  const canSellBrs = brand?.can_sell_brs === true;
  const { lastEvent, refreshAt } = useEvents();

  const [standards, setStandards] = useState<StandardWithPms[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);

  const [brsStandards, setBrsStandards] = useState<StandardWithPms[]>([]);
  const [brsStandardsLoading, setBrsStandardsLoading] = useState(false);
  const [brsStandardsError, setBrsStandardsError] = useState<Error | string | null>(null);

  // Own-standards leg, moved from useStandards.ts unchanged. Cache-first, then
  // reconcile in the background, so stale offline data self-heals.
  const syncStandardsToIndexedDB = useCallback(async () => {
    try {
      const data = await getStandards();
      await deleteAllStandards();
      if (data.length > 0) {
        await saveStandards(data, sessionBrandId);
      }
      setError(null);
    } catch (err) {
      console.error("[StandardsProvider] Background sync failed:", err);
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [sessionBrandId]);

  // Reports a cache hit so the caller can skip a background sync that would hit the
  // same endpoint twice.
  const loadStandardsFromCache = useCallback(async (): Promise<boolean> => {
    try {
      const cached = await getAllStandards(sessionBrandId);
      if (cached.length > 0) {
        setStandards(cached);
        return true;
      }
      const data = await getStandards();
      const result = data ?? [];
      setStandards(result);
      if (result.length > 0) {
        await deleteAllStandards();
        await saveStandards(result, sessionBrandId);
      }
      return false;
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      // Treat a failed load as a cache hit so the caller still syncs: that is
      // the path most likely to recover.
      return true;
    } finally {
      setIsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    // Mirrors CultivarsProvider: no brand means no session, so every call in
    // bootstrap would 401. The effect re-runs when the brand lands.
    if (!sessionBrandId) return;

    let isMounted = true;

    const bootstrap = async () => {
      const servedFromCache = await loadStandardsFromCache();
      if (servedFromCache) await syncStandardsToIndexedDB();

      if (isMounted) {
        const updatedStandards = await getAllStandards(sessionBrandId);
        setStandards(updatedStandards);
      }
    };

    void bootstrap();
    return () => { isMounted = false; };
  }, [loadStandardsFromCache, syncStandardsToIndexedDB, sessionBrandId]);

  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "brand_standards") {
      const handleSSE = async () => {
        await syncStandardsToIndexedDB();

        const updatedStandards = await getAllStandards(sessionBrandId);
        setStandards(updatedStandards);
      };
      void handleSSE();
    }
  }, [lastEvent, syncStandardsToIndexedDB, sessionBrandId]);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    await syncStandardsToIndexedDB();
    await loadStandardsFromCache();
  }, [syncStandardsToIndexedDB, loadStandardsFromCache]);

  const syncBrsStandards = useCallback(async () => {
    setBrsStandardsLoading(true);
    try {
      setBrsStandards(await getBrsStandards(sessionBrandId));
      setBrsStandardsError(null);
    } catch (err) {
      // Keep whatever the cache gave us: an offline sync must not collapse into an
      // empty list, which reads as a brand with no standards at all.
      console.error("[StandardsProvider] BRS standards sync failed:", err);
      setBrsStandardsError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBrsStandardsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    if (!sessionBrandId || canSellBrs) return;
    let isMounted = true;
    void (async () => {
      const cached = await getCachedBrsStandards(sessionBrandId);
      if (isMounted && cached.length > 0) setBrsStandards(cached);
      if (isMounted) await syncBrsStandards();
    })();
    return () => { isMounted = false; };
  }, [sessionBrandId, canSellBrs, syncBrsStandards, refreshAt]);

  useEffect(() => {
    if (!lastEvent || lastEvent.entity !== "brand_standards") return;
    if (canSellBrs) return;
    void syncBrsStandards();
  }, [lastEvent, canSellBrs, syncBrsStandards]);

  return (
    <StandardsContext.Provider
      value={{ standards, isLoading, error, refetch, brsStandards, brsStandardsLoading, brsStandardsError }}
    >
      {children}
    </StandardsContext.Provider>
  );
}
```

The own-standards leg above is `useStandards.ts` moved verbatim — only the import paths and the log prefix change. Its comments document decisions, not mechanics; keep them.

Note the two `brand_standards` effects are separate on purpose: the own leg re-reads IndexedDB after its sync, the BRS leg does not cache-read again because `syncBrsStandards` already sets state from the response.

When `canSellBrs` is true, `brsStandards` stays `[]` and `brsStandardsLoading` stays `false`, which is exactly what Task 8 needs — that branch never reads them.

- [ ] **Step 5: Turn `useStandards` into a consumer**

Replace the whole of `app/src/features/standards/useStandards.ts` with:

```ts
import { useStandardsContext } from "./context/StandardsContext";

// One bootstrap and one SSE listener for the whole app: this used to run per call
// site, and it has two.
export const useStandards = useStandardsContext;
```

- [ ] **Step 6: Export and mount**

Add to `app/src/features/standards/index.ts`:

```ts
export * from './context/StandardsContext';
export * from './context/StandardsProvider';
```

In `app/src/main.tsx`, import `StandardsProvider` and wrap `CultivarsProvider` with it, inside `AuthProvider`. Mirror the identical change in `renderApp` in `app/src/test/utils.tsx`.

- [ ] **Step 7: Run the provider test, then the full app suite**

```bash
cd app && npm test -- src/features/standards && npm test && npm run lint && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json
```

Expected: PASS. `useSpvCalculator.test.ts` still passes here — it mocks `@/features/standards` wholesale, so it is insulated until Task 8.

- [ ] **Step 8: Commit**

```bash
git add app/src/features/standards/context app/src/features/standards/useStandards.ts app/src/features/standards/index.ts app/src/main.tsx app/src/test/utils.tsx
git commit -m "feat(app): prefetch and cache BRS standards in a standards provider"
```

---

### Task 8: Branch the calculator on the licence

**Files:**
- Modify: `app/src/features/calculator/hooks/useSpvCalculator.ts:11,46-51,58-104`
- Modify: `app/src/features/calculator/hooks/useSpvCalculator.test.ts:128-175`

**Interfaces:**
- Consumes: `useStandards()`'s BRS fields from Task 7; `brand.can_sell_brs` from Task 5.
- Produces: unchanged public shape — `standards`, `standardsLoading`, `standardsError` keep their names and types, so `SPVCalculator.tsx` needs no edit.

- [ ] **Step 1: Rewrite the BRS tests against the new contract**

In `app/src/features/calculator/hooks/useSpvCalculator.test.ts`, extend the `@/features/standards` mock to return the new fields and add a mutable auth mock:

```ts
const { authState } = vi.hoisted(() => ({
  authState: { brand: { id: 'brand-1', can_sell_brs: false } },
}))
vi.mock('@/features/auth', () => ({ useAuth: () => authState }))
vi.mock('@/features/standards', () => ({
  useStandards: () => ({
    standards: [{ id: 's1', name: 'Podium', pms: { c1: 8 } }],
    isLoading: false,
    error: null,
    refetch: () => {},
    brsStandards: [{ id: 'b1', name: 'Ponto Alto', pms: {} }],
    brsStandardsLoading: false,
    brsStandardsError: null,
  }),
}))
```

Delete the three tests in the `useSPVCalculator BRS standards` block that drive `getBrsStandardsMock` — the fetch no longer lives in this hook, and the `partner_brands` event they simulate is never delivered to a brand session (`brandVisibleEntities`, `api/internal/sse/service.go:18`). Replace them with:

```ts
describe('useSPVCalculator BRS standards', () => {
  beforeEach(() => {
    sessionStorage.clear()
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  it('shows the BRS list for a BRS cultivar when the brand cannot sell BRS', () => {
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standards).toEqual([{ id: 'b1', name: 'Ponto Alto', pms: {} }])
  })

  // The endpoint would resolve to this brand itself, so its own standards already
  // are the BRS standards — and they are already in memory.
  it('shows its own standards for a BRS cultivar when the brand can sell BRS', () => {
    authState.brand = { id: 'brand-1', can_sell_brs: true }
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standards).toEqual([{ id: 's1', name: 'Podium', pms: { c1: 8 } }])
  })

  it('leaves a non-BRS cultivar on its own standards either way', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.setForm({ ...result.current.form, cultivarName: 'Marandu' })
    })

    expect(result.current.standards).toEqual([{ id: 's1', name: 'Podium', pms: { c1: 8 } }])
  })
})
```

- [ ] **Step 2: Run and confirm they fail for the right reason**

```bash
cd app && npm test -- src/features/calculator/hooks/useSpvCalculator.test.ts
```

Expected: the licensed-brand test FAILS because the hook still branches on `isBrsCultivar` alone. If instead everything errors on a missing `getBrsStandards` export from the mock, remove that import from the hook first.

- [ ] **Step 3: Rewrite the hook's BRS section**

In `app/src/features/calculator/hooks/useSpvCalculator.ts`: drop the `getBrsStandards` import, the three `brsStandards*` `useState`s, `brsRequestIdRef`, `fetchBrsStandards`, both BRS effects, and the now-unused `useEvents` import if nothing else uses it. Replace with:

```ts
  const {
    standards,
    brsStandards,
    brsStandardsLoading,
    brsStandardsError,
  } = useStandards();
```

That destructuring replaces the bare `const { standards } = useStandards();` at line 51. Then, where `activeStandards` is derived today (lines 102-104), put:

```ts
  // The BRS endpoint resolves to the session brand when it holds the licence, so a
  // licensed brand is already looking at the right list.
  const useBrsStandards = isBrsCultivar && brand?.can_sell_brs !== true;
  const activeStandards = useBrsStandards ? brsStandards : standards;
  const standardsLoading = useBrsStandards ? brsStandardsLoading : false;
  const standardsError = useBrsStandards ? brsStandardsError : null;
```

Update the stale comment at line 46: `useStandards` is now a context read, and it has two call sites.

- [ ] **Step 4: Run the calculator suite**

```bash
cd app && npm test -- src/features/calculator && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/calculator/hooks/useSpvCalculator.ts app/src/features/calculator/hooks/useSpvCalculator.test.ts
git commit -m "feat(app): skip the BRS standards fetch for a licensed brand"
```

---

### Task 9: Short-circuit the PDF watermark

Careful here. `usePdfWatermark`'s contract is wider than a logo URL: `GeneratePDFDialog.tsx:298` renders the licence warning from `brsBrand.name`, and `brsUnavailable` (`usePdfWatermark.ts:100`) disables Generate whenever `brsWatermarkData` is null. Falling through to the non-BRS path would block generation for every licensed brand. The fix computes locally what the server already returns.

**Files:**
- Modify: `app/src/features/calculator/hooks/usePdfWatermark.ts:27-98`
- Test: `app/src/features/calculator/hooks/usePdfWatermark.test.ts` (create)

**Interfaces:**
- Consumes: `brand.can_sell_brs`, `partner` from `useAuth()`.
- Produces: unchanged hook shape. For a licensed brand `brsBrand` is the session brand, `brsWatermarkData` is populated from `brand.logo_image_id`, and `brsUnavailable` is `false`.

- [ ] **Step 1: Write the failing test**

Create `app/src/features/calculator/hooks/usePdfWatermark.test.ts`:

```ts
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { usePdfWatermark } from './usePdfWatermark'

const { authState, getBrsBrandMock, getImageURLMock } = vi.hoisted(() => ({
    authState: {
        brand: { id: 'brand-1', name: 'Own Brand', logo_image_id: 'logo-1', partner_id: 'p1', can_sell_brs: true },
        partner: { id: 'p1', logo_image_id: 'plogo-1' },
    },
    getBrsBrandMock: vi.fn(),
    getImageURLMock: vi.fn(),
}))

vi.mock('@/features/auth', () => ({
    useAuth: () => authState,
    SessionExpiredError: class SessionExpiredError extends Error {},
}))
vi.mock('@/features/brs', () => ({ getBrsBrand: getBrsBrandMock }))
vi.mock('@/features/images', () => ({ getImageURL: getImageURLMock }))
vi.mock('@/features/partners', () => ({ getPartnerByID: vi.fn() }))

beforeEach(() => {
    getBrsBrandMock.mockReset().mockResolvedValue(null)
    getImageURLMock.mockReset().mockResolvedValue({ url: 'https://cdn/logo.png' })
    authState.brand.can_sell_brs = true
})

describe('usePdfWatermark for a licensed brand', () => {
    // The server resolves this brand to itself, so the round trip only re-derives
    // what the session already knows.
    it('resolves the watermark without calling getBrsBrand', async () => {
        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsWatermarkData).not.toBeNull())
        expect(getBrsBrandMock).not.toHaveBeenCalled()
        expect(getImageURLMock).toHaveBeenCalledWith('logo-1')
    })

    // The regression this guards: a null brsBrand leaves brsUnavailable true, which
    // disables Generate for every licensed brand.
    it('keeps Generate enabled and names the session brand in the warning', async () => {
        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsUnavailable).toBe(false))
        expect(result.current.brsBrand?.name).toBe('Own Brand')
    })

    it('still resolves the holder over the network when the brand is not licensed', async () => {
        authState.brand.can_sell_brs = false
        getBrsBrandMock.mockResolvedValue({
            id: 'brs-1', name: 'Ponto Alto', partner_logo_image_id: 'x', brand_logo_image_id: 'brs-logo',
        })

        const { result } = renderHook(() => usePdfWatermark(true))

        await waitFor(() => expect(result.current.brsBrand?.name).toBe('Ponto Alto'))
        expect(getImageURLMock).toHaveBeenCalledWith('brs-logo')
    })
})
```

- [ ] **Step 2: Run it and confirm it fails for the right reason**

```bash
cd app && npm test -- src/features/calculator/hooks/usePdfWatermark.test.ts
```

Expected: the first test FAILS on `getBrsBrandMock` having been called once.

- [ ] **Step 3: Resolve the brand locally when licensed**

In `app/src/features/calculator/hooks/usePdfWatermark.ts`, take `partner` from `useAuth()` and replace the single `getBrsBrand` call inside the effect with:

```ts
                // resolveBrsBrand returns the session brand itself when it holds the
                // licence, so a licensed brand can answer this without the server.
                const resolvedBrand = brand?.can_sell_brs
                    ? {
                        id: brand.id,
                        name: brand.name,
                        partner_logo_image_id: partner?.logo_image_id ?? '',
                        brand_logo_image_id: brand.logo_image_id,
                    }
                    : await getBrsBrand(brand?.id ?? '');
```

Add `brand?.can_sell_brs`, `brand?.name`, `brand?.logo_image_id` and `partner?.logo_image_id` to the effect's dependency array beside the existing `brand?.id`. Everything downstream — the `getImageURL` call, the `logo-failed` branch, `brsWatermarkData`, `brsUnavailable` — is untouched.

- [ ] **Step 4: Run the calculator suite**

```bash
cd app && npm test -- src/features/calculator && npm run lint && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json
```

Expected: PASS, including the existing `GeneratePDFDialog.test.tsx` and `ComparisonPdfDialog.test.tsx`.

- [ ] **Step 5: Commit**

```bash
git add app/src/features/calculator/hooks/usePdfWatermark.ts app/src/features/calculator/hooks/usePdfWatermark.test.ts
git commit -m "feat(app): resolve the BRS watermark locally for a licensed brand"
```

---

### Task 10: Verify end to end, document, bump

**Files:**
- Modify: `docs/STATUS.md`, `docs/HANDOFF.md`
- Modify: `VERSION` and its copies, via `./bump-version.sh minor`

**Interfaces:**
- Consumes: every task above.
- Produces: nothing further depends on this.

- [ ] **Step 1: Run every suite both components ship with**

```bash
cd api && go build ./... && go vet ./... && gofmt -l . && go test ./...
cd ../app && npm run lint && npm test && npm run build && npm run check:tokens && npm run check:csp && npm run check:sw
```

Expected: all green. `npm run build` is also the real typecheck. Read any failure before touching anything — a failure here is information about a task above, not noise.

- [ ] **Step 2: Verify in a real browser**

Use the `run-sator` skill to bring up postgres, api, app, then the `playwright-chromium` skill to drive it. Check, with the network panel open:

1. Signed in as the BRS default brand, select a BRS cultivar. Expect **no** `/standards/brs` request, and the standards dropdown populated immediately.
2. Generate a PDF for that BRS cultivar. Expect **no** `/brs-brand` request, an enabled Generate button, and the warning naming the session brand.
3. Sign in as a brand without the licence. Expect one `/standards/brs` request at boot, before any cultivar is selected. Reload, select a BRS cultivar: the dropdown fills from cache with no spinner.
4. With that session open, toggle `can_sell_brs` for it in `admin/`. Expect a `session_refresh` frame on the events stream and the app to stop using the default holder's standards without a reload.

Stop the services when done (`./run down`) — port 8080 gets squatted otherwise.

- [ ] **Step 3: Update the docs**

In `docs/STATUS.md`, record: `can_sell_brs` now rides the brand auth response; the `session_refresh` control frame and why `partner_brands` stays invisible to brand sessions; `StandardsProvider` as the single owner of both standards lists; BRS standards cached and prefetched at boot; the licensed-brand short-circuits in the calculator and the watermark. In `docs/HANDOFF.md`, update the BRS standards path and the SSE frame list to match.

- [ ] **Step 4: Bump the version**

```bash
./bump-version.sh minor
```

Additive field, additive frame, no route-prefix change.

- [ ] **Step 5: Commit**

```bash
git add docs/STATUS.md docs/HANDOFF.md VERSION api/VERSION app/VERSION admin/VERSION
git commit -m "docs: record the BRS standards prefetch and the session_refresh frame"
```

Check `git status` before staging: subdirectory VERSION copies are whatever `bump-version.sh` actually wrote — stage those paths, and nothing that another agent left behind.

---

## Notes for the executor

- The `session_refresh` frame is not replayed after a disconnect, by design — the boot `getMe()` in Task 5 is what covers a session that was offline when a licence flipped. Do not add replay.
- Do not add `partner_brands` to `brandVisibleEntities`. A brand session is reachable with a guessed 4-digit code; the payload-free frame exists precisely to avoid widening that.
- jsdom is adequate for every test here — no layers, portals, stacking or paint order are involved. The browser pass in Task 10 is about network behaviour, not rendering.
