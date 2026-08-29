# BRS Restricted-Sell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a BRS report, keep the user's own partner logo while the brand logo comes from the licensed BRS brand; and scope the calculator's standards dropdown to that same resolved brand whenever a BRS cultivar is selected.

**Architecture:** Both halves resolve through one existing function, `PartnerBrandService.ResolveBrsBrandForSession` — the session's own brand when it holds `can_sell_brs`, otherwise the single `is_default_brs_brand` brand (seeded as "Ponto Alto"). Task 1 is a frontend-only correction to which logo field is read for which slot. Task 2 adds one read-only endpoint that runs the same resolution and returns that brand's standards, plus the client fetch that feeds the dropdown.

**Tech Stack:** Go 1.x + pgx/v5 + sqlc; React 19 + TypeScript + Chakra 3 + Vite in `app/`; vitest; jsPDF.

**Spec:** `docs/superpowers/specs/2026-08-01-brs-restricted-sell-design.md`

## Global Constraints

- No migration, no schema change, no `sqlc generate` — every query this plan needs already exists.
- The new endpoint is read-only: no transaction, no `events` row, no SSE broadcast.
- All domain errors go in `internal/my_errors` and must be in the `HTTPStatus` switch. This plan adds none — it reuses `ErrNoBrsBrandConfigured`.
- Frontend feature modules are imported through their barrel `index.ts` only.
- Any `app/` store holding brand-scoped data must stamp `sessionBrandId` and treat a mismatch as a cache miss, per `app/src/features/brs/api.ts`.
- Portuguese-first for user-facing strings; add keys to all three of `app/src/i18n/translations/{pt,en,es}.ts`.
- This plan adds an endpoint without changing any existing response shape — additive, so **no API major bump**.
- Verification (mirrors CI): `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`; `cd app && npm test && npx tsc -b --noEmit && npm run lint`.
- Never commit unless the plan step says to, and never push.

---

## File Structure

**Task 1 (frontend only, no backend):**
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx` — read the session's own partner logo, not the resolved BRS brand's.
- Modify: `app/src/lib/pdf/pdf.ts` — split the watermark fallback so only the brand logo is fatal.

**Task 2 (backend endpoint):**
- Modify: `api/internal/partner_brands/service.go` — a thin ID-only resolver wrapper.
- Modify: `api/internal/standard/handler.go` — the new handler + its resolver dependency.
- Modify: `api/internal/server/routes.go` — wiring and the route.
- Test: `api/internal/standard/handler_test.go`.

**Task 3 (frontend fetch + dropdown):**
- Create: `app/src/features/standards/brsApi.ts`
- Modify: `app/src/features/standards/index.ts`, `app/src/lib/db` (new object store), `app/src/features/calculator/hooks/useSpvCalculator.ts`

Task 1 is first because it is frontend-only, small, and independently shippable; Task 3 depends on Task 2's endpoint existing.

---

### Task 1: Own partner logo, licensed brand logo

**Files:**
- Modify: `app/src/lib/pdf/watermark.ts` (`resolveWatermark` becomes a composition, not a selection)
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx` — the BRS pre-resolution `useEffect` (~line 94), the partner-logo fetch currently gated behind `if (!isBrs)` (~line 225), and the `watermarkFallbacks` override (~line 262)
- Test: `app/src/lib/pdf/watermark.test.ts`, `app/src/features/calculator/components/GeneratePDFDialog.test.tsx`

**Interfaces:**
- Consumes: `getBrsBrand(sessionBrandId)` from `@/features/brs` (unchanged), `getPartnerByID`, `getImageURL` (unchanged).
- Produces: `resolveWatermark(cultivarIsBrs: boolean, sessionWatermark: WatermarkData, brsWatermark: WatermarkData | null): WatermarkData | null` — same signature, **different semantics**: for a BRS cultivar it now returns `{ partnerLogoUrl: sessionWatermark.partnerLogoUrl, partnerBrandLogoUrl: brsWatermark.partnerBrandLogoUrl }` rather than `brsWatermark` wholesale.

**Context for the implementer — read this before editing, the current structure is not what it looks like:**

1. `resolveWatermark` (`app/src/lib/pdf/watermark.ts`) today *selects* one of two whole `WatermarkData` objects: `cultivarIsBrs ? brsWatermark : sessionWatermark`. For a BRS report that takes **both** logos from the resolved brand, which is the bug — an unlicensed user's own partner identity vanishes from their own report. It must instead *compose*: own partner logo + resolved brand's brand logo.

2. In `GeneratePDFDialog.tsx`'s `handleGenerate`, the entire session-watermark fetch (partner logo *and* brand logo) sits inside `if (!isBrs) { ... }` (~line 225). For a BRS cultivar `sessionWatermark` is therefore never populated at all. The partner-logo half of that block must be hoisted out so it runs for both branches; the session *brand*-logo half stays gated, since a BRS report never uses the session's own brand logo.

3. `WatermarkFallbacks` (`app/src/lib/pdf/types.ts:6`) has **both** properties required (`partnerLogo: string | null`, `partnerBrandLogo: string | null`) — an object literal omitting one will not typecheck.

4. The `logo-failed` error state is set in the pre-resolution `useEffect` by `if (!partnerLogoUrl || !partnerBrandLogoUrl)` (~line 134). That `partnerLogoUrl` is the *resolved BRS brand's* partner logo, which this change stops using entirely — so that half of the condition must go, not just be relaxed.

- [x] **Step 1: Write the failing unit test for `resolveWatermark`**

In `app/src/lib/pdf/watermark.test.ts`, add:

```ts
it('pairs the session partner logo with the licensed brand logo for a BRS cultivar', () => {
    const session = { partnerLogoUrl: 'own-partner.png', partnerBrandLogoUrl: 'own-brand.png' }
    const brs = { partnerLogoUrl: 'ponto-alto-partner.png', partnerBrandLogoUrl: 'ponto-alto-brand.png' }

    expect(resolveWatermark(true, session, brs)).toEqual({
        partnerLogoUrl: 'own-partner.png',
        partnerBrandLogoUrl: 'ponto-alto-brand.png',
    })
})
```

Keep the file's existing cases (non-BRS returns the session watermark; BRS with a `null` brs watermark returns `null`) passing unchanged.

- [x] **Step 2: Run it to verify it fails**

Run: `cd app && npm test -- watermark`
Expected: FAIL — `partnerLogoUrl` comes back as `'ponto-alto-partner.png'`, because the function returns `brsWatermark` wholesale today.

- [x] **Step 3: Make `resolveWatermark` compose**

In `app/src/lib/pdf/watermark.ts`:

```ts
export function resolveWatermark(
  cultivarIsBrs: boolean,
  sessionWatermark: WatermarkData,
  brsWatermark: WatermarkData | null
): WatermarkData | null {
  if (!cultivarIsBrs) return sessionWatermark;
  if (!brsWatermark) return null;
  // A BRS report carries the licensed brand's mark, but it is still issued
  // by the logged-in user's own partner — only the brand logo is swapped.
  return {
    partnerLogoUrl: sessionWatermark.partnerLogoUrl,
    partnerBrandLogoUrl: brsWatermark.partnerBrandLogoUrl,
  };
}
```

- [x] **Step 4: Run it to verify it passes**

Run: `cd app && npm test -- watermark`
Expected: PASS, all cases in the file.

- [x] **Step 5: Write the failing dialog tests**

In `app/src/features/calculator/components/GeneratePDFDialog.test.tsx`, using the existing `openGeneratePdfDialogForBrsCultivar` helper (~line 166) and the stubbing style of the existing logo-failure test (~line 259):

```tsx
it('still enables Generate when only the licensed brand\'s partner logo fails, for a BRS cultivar', async () => {
    // Stub getImageURL so the call for resolvedBrand.partner_logo_image_id
    // rejects and the call for resolvedBrand.brand_logo_image_id resolves.
    const { dialog } = await openGeneratePdfDialogForBrsCultivar()
    expect(within(dialog).getByRole('button', { name: /gerar/i })).toBeEnabled()
})
```

The existing test "disables Generate and shows the logo-failure message when a logo fails to load (regression for Bug A)" must keep passing — if it stubs the *brand* logo as failing it needs no change; if it stubs the partner logo, retarget it at the brand logo so it still covers the case that must block.

- [x] **Step 6: Run them to verify the new one fails**

Run: `cd app && npm test -- GeneratePDFDialog`
Expected: the new test FAILS — Generate is disabled, because `if (!partnerLogoUrl || !partnerBrandLogoUrl)` in the pre-resolution effect sets `logo-failed` on either failure.

- [x] **Step 7: Stop requiring the resolved brand's partner logo**

In the pre-resolution `useEffect` (~line 94), delete the fetch of `resolvedBrand.partner_logo_image_id` and its `partnerLogoUrl` variable entirely — this change never uses that image again. Narrow the guard to the brand logo alone:

```tsx
                if (!partnerBrandLogoUrl) {
                    setBrsError('logo-failed');
                    return;
                }

                // partnerLogoUrl is filled in at generate time from the
                // session's own partner; only the brand logo is resolved here.
                setBrsWatermarkData({ partnerLogoUrl: '', partnerBrandLogoUrl });
```

Keep `unconfigured` and `session-expired` exactly as they are.

- [x] **Step 8: Fetch the session's own partner logo for BRS reports too**

In `handleGenerate`, the partner-logo fetch currently sits inside `if (!isBrs) { ... }` (~line 225). Hoist just that half out so it runs unconditionally, leaving the session *brand*-logo fetch gated behind `!isBrs`:

```tsx
            // The issuing partner is the logged-in user's own on every
            // report, BRS or not — only the brand mark differs.
            let partnerLogoUrl = '';
            if (brand?.partner_id) {
                try {
                    const partnerData = await getPartnerByID(brand.partner_id);
                    if (partnerData?.logo_image_id) {
                        partnerLogoUrl = (await getImageURL(partnerData.logo_image_id)).url;
                    }
                } catch (apiError) {
                    console.warn("Unable to retrieve partner data for the watermark:", apiError);
                }
            }

            let partnerBrandLogoUrl = '';
            if (!isBrs && brand?.logo_image_id) {
                try {
                    partnerBrandLogoUrl = (await getImageURL(brand.logo_image_id)).url;
                } catch (apiError) {
                    console.warn("Unable to retrieve brand logo for the watermark:", apiError);
                }
            }

            const sessionWatermark = { partnerLogoUrl, partnerBrandLogoUrl };
```

`sessionWatermark` is currently declared with `let` before the `if (!isBrs)` block — replace that declaration and the block with the above.

- [x] **Step 9: Split the watermark fallback**

In `GeneratePDFDialog.tsx` (~line 262 — this is in the dialog, **not** in `pdf.ts`):

```tsx
            const watermarkFallbacks: WatermarkFallbacks = isBrs
                // The licensed brand logo has no fallback on purpose: an
                // approximate brand mark on a BRS report is the exact
                // compliance failure this feature exists to prevent, so
                // generation aborts instead. The partner logo is the user's
                // own either way, so it degrades to the bundled art like any
                // other report.
                ? { partnerLogo: BUNDLED_WATERMARK_FALLBACKS.partnerLogo, partnerBrandLogo: null }
                : BUNDLED_WATERMARK_FALLBACKS;
```

Both properties are required by the `WatermarkFallbacks` interface, so neither can be omitted.

- [x] **Step 10: Run the tests to verify they pass**

Run: `cd app && npm test -- GeneratePDFDialog watermark`
Expected: PASS, including the pre-existing brand-logo-failure regression test.

- [x] **Step 11: Run the full app suite**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint`
Expected: all pass.

- [x] **Step 12: Commit**

```bash
git add app/src
git commit -m "fix(app): keep the user's own partner logo on BRS reports"
```

---

### Task 2: `GET /standards/brs` endpoint

**Files:**
- Modify: `api/internal/partner_brands/service.go` (add after `ResolveBrsBrandForSession`, ~line 425)
- Modify: `api/internal/standard/handler.go` (add the dependency to `NewStandardHandler`, ~line 16, and the new method next to `ListForSession`, ~line 263)
- Modify: `api/internal/server/routes.go:77` (wiring) and `:209` (route)
- Test: `api/internal/standard/handler_test.go`

**Interfaces:**
- Consumes: `StandardService.ListStandardsWithPmsForBrand(ctx, brandID) ([]StandardWithPmsModel, error)` (exists), `PartnerBrandService.ResolveBrsBrandForSession` (exists).
- Produces:
  - `func (s *PartnerBrandService) ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error)`
  - `type BrsBrandResolver interface { ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error) }` in package `standard`
  - `func NewStandardHandler(service *StandardService, brs BrsBrandResolver) *StandardHandler` (signature change — the existing single-argument call in `routes.go` must be updated)
  - `func (h *StandardHandler) ListBrsForSession(w http.ResponseWriter, r *http.Request)`
  - Route `GET /api/v{major}/standards/brs`, response identical in shape to `GET /standards` (`[]StandardWithPmsResponse`: `{id, name, pms}`).

**Design note for the implementer:** the resolver is declared as an interface *in package `standard`*, returning only a `uuid.UUID`, specifically so `standard` does not import `partner_brands`. `*PartnerBrandService` satisfies it structurally. Do not import `partner_brands` into `standard`.

- [x] **Step 1: Write the failing handler test**

In `api/internal/standard/handler_test.go`, add a fake resolver and three cases. Follow the existing tests in that file for how the handler, context subject id, and response are set up:

```go
type fakeBrsResolver struct {
	id  uuid.UUID
	err error
}

func (f fakeBrsResolver) ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error) {
	return f.id, f.err
}
```

Cases:
1. Resolver returns the session's own brand id → the response contains that brand's standards.
2. Resolver returns a *different* brand id (the unlicensed-falls-back-to-default case) → the response contains the *other* brand's standards, proving the handler lists for the resolved id rather than the session id.
3. Resolver returns `myerrors.ErrNoBrsBrandConfigured` → HTTP status matches `myerrors.HTTPStatus(myerrors.ErrNoBrsBrandConfigured)` (assert against that call, not a hardcoded number).

- [x] **Step 2: Run the tests to verify they fail**

Run: `cd api && go test ./internal/standard/...`
Expected: FAIL — compile error, `ListBrsForSession` and `BrsBrandResolver` are undefined.

- [x] **Step 3: Add the ID-only resolver wrapper**

In `api/internal/partner_brands/service.go`, after `ResolveBrsBrandForSession`:

```go
// ResolveBrsBrandIDForSession is ResolveBrsBrandForSession narrowed to just
// the brand id, so consumers that only need "whose data applies to a BRS
// report" (e.g. the standards handler) can depend on a one-method interface
// instead of importing this package's models.
func (s *PartnerBrandService) ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error) {
	brand, err := s.ResolveBrsBrandForSession(ctx, brandID)
	if err != nil {
		return uuid.Nil, err
	}
	return brand.ID, nil
}
```

- [x] **Step 4: Add the interface, dependency, and handler**

In `api/internal/standard/handler.go`, add the interface and extend the constructor:

```go
// BrsBrandResolver reports which brand's data applies to a BRS cultivar for
// the calling session — its own brand when licensed, otherwise the
// configured default. Declared here as a one-method interface so this
// package does not depend on partner_brands.
type BrsBrandResolver interface {
	ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error)
}
```

Add a `brs BrsBrandResolver` field to `StandardHandler`, take it as the second parameter of `NewStandardHandler`, and assign it.

Then the handler, next to `ListForSession`:

```go
// ListBrsForSession returns the standards that apply when the session is
// calculating with a BRS cultivar: its own when it is licensed to sell BRS,
// otherwise the default BRS brand's. Same resolution as the report
// watermark, so the standards and the logo can never disagree about which
// brand is carrying the cultivar.
func (h *StandardHandler) ListBrsForSession(w http.ResponseWriter, r *http.Request) {
	brandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	resolvedID, err := h.brs.ResolveBrsBrandIDForSession(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	standards, err := h.service.ListStandardsWithPmsForBrand(r.Context(), resolvedID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithPmsResponses(standards))
}
```

- [x] **Step 5: Wire it up**

In `api/internal/server/routes.go`, update line 77 to pass the resolver:

```go
	standardHandler := standard.NewStandardHandler(standardService, partnerBrandsService)
```

`partnerBrandsService` is already constructed at line 58, above this — no reordering needed.

Register the route next to the existing session-scoped one (~line 209). It must come **before** any pattern that could swallow it; `/standards/{id}/pms` is a different depth so there is no conflict, but keep the literal route adjacent to `GET /standards` for readability:

```go
	handle("GET    "+api+"/standards/brs", brandOnly(standardHandler.ListBrsForSession))
```

- [x] **Step 6: Run the tests to verify they pass**

Run: `cd api && go test ./internal/standard/... ./internal/partner_brands/...`
Expected: PASS, all three new cases.

- [x] **Step 7: Run the full API verification**

Run: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`
Expected: `gofmt -l .` prints nothing; everything else passes.

- [x] **Step 8: Commit**

```bash
git add api/
git commit -m "feat(api): add GET /standards/brs scoped to the resolved BRS brand"
```

---

### Task 3: Feed the resolved standards into the calculator dropdown

**Files:**
- Create: `app/src/features/standards/brsApi.ts`
- Modify: `app/src/features/standards/index.ts`
- Modify: `app/src/lib/db` (bump `DB_VERSION`, add the `brs_standards` object store)
- Modify: `app/src/features/calculator/hooks/useSpvCalculator.ts`
- Test: `app/src/features/standards/brsApi.test.ts`, `app/src/features/calculator/components/SPVCalculator.test.tsx`

**Interfaces:**
- Consumes: `GET /standards/brs` from Task 2; `StandardWithPms` type (exists); `withRefresh`, `SessionExpiredError`, `jsonFetch`, `parseResponse`, `openDB` (all exist).
- Produces: `getBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]>`.

**Design note for the implementer:** model this on `app/src/features/brs/api.ts` (`getBrsBrand`), **not** on `useStandards.ts`. `getBrsBrand` is network-first — it always hits the network, using IndexedDB only as an offline fallback, and has no SSE listener. That is the right shape here for a concrete reason: flipping a brand's `can_sell_brs` broadcasts a `partner_brands` SSE event, not `brand_standards`, so a cache-first hook listening on `brand_standards` (as `useStandards` does) would keep serving standards resolved under a stale license. Network-first sidesteps that entirely.

- [x] **Step 1: Write the failing test**

Create `app/src/features/standards/brsApi.test.ts`, mirroring the structure of `app/src/features/brs/api.test.ts` (read it first — it already stubs `fetch`, IndexedDB, and `withRefresh`). Cases:

1. Returns the parsed standards on a successful fetch and caches them.
2. On a network failure, returns the cached standards **when the cached `sessionBrandId` matches**.
3. On a network failure, returns `[]` when the cached `sessionBrandId` is a *different* brand (stale-brand cache is treated as a miss).
4. Returns `[]` on a 404 / `ErrNoBrsBrandConfigured` response rather than throwing.
5. Re-throws `SessionExpiredError` rather than falling back to cache.

- [x] **Step 2: Run the test to verify it fails**

Run: `cd app && npm test -- brsApi`
Expected: FAIL — the module does not exist.

- [x] **Step 3: Add the object store**

In `app/src/lib/db/index.ts`, bump `DB_VERSION` from `5` to `6` (line 9) and add the store to `onupgradeneeded`, after the `standards` block:

```ts
      if (!db.objectStoreNames.contains("brs_standards")) {
        db.createObjectStore("brs_standards", { keyPath: "id" });
      }
```

The guarded `if (!contains(...))` form matters: `onupgradeneeded` runs for users on any older version, so every store must be created idempotently rather than assuming a specific prior version.

- [x] **Step 4: Write `getBrsStandards`**

Create `app/src/features/standards/brsApi.ts`, structurally mirroring `app/src/features/brs/api.ts`:

```ts
import { API_BASE, jsonFetch, parseResponse } from "@/lib/api";
import { withRefresh, SessionExpiredError } from "@/features/auth";
import { openDB } from "@/lib/db";
import type { StandardWithPms } from "./types";

const ENDPOINT = `${API_BASE}/standards/brs`;
const STORE = "brs_standards";

type CachedBrsStandard = StandardWithPms & { sessionBrandId: string };
```

Write `cacheBrsStandards(standards, sessionBrandId)` and `getCachedBrsStandards(sessionBrandId)` following `brs/api.ts`'s clear-then-put and stamp-check pattern — a cached row whose `sessionBrandId` differs from the current session's is a cache miss, exactly as in that file.

Then:

```ts
// Network-first, unlike the cache-first useStandards(): the resolved BRS
// brand depends on a can_sell_brs flag whose changes broadcast on the
// partner_brands SSE entity, not brand_standards — a cached copy could
// therefore be resolved under a license the brand no longer holds. The
// cache is an offline fallback only.
export async function getBrsStandards(sessionBrandId: string): Promise<StandardWithPms[]> {
  let res: Response;
  try {
    res = await withRefresh(() => jsonFetch(ENDPOINT, "GET"));
  } catch (e) {
    if (e instanceof SessionExpiredError) throw e;
    return getCachedBrsStandards(sessionBrandId);
  }
  // No default BRS brand configured: an empty dropdown that falls through to
  // the "Other" custom-PMS option, not an error state.
  if (res.status === 404) return [];
  const standards = await parseResponse<StandardWithPms[]>(res, "Failed to fetch BRS standards");
  await cacheBrsStandards(standards, sessionBrandId);
  return standards;
}
```

Export it from `app/src/features/standards/index.ts`.

- [x] **Step 5: Run the test to verify it passes**

Run: `cd app && npm test -- brsApi`
Expected: PASS, all five cases.

- [x] **Step 6: Write the failing calculator test**

Add to `app/src/features/calculator/components/SPVCalculator.test.tsx`, following its existing cultivar-selection tests:

```tsx
it('offers the BRS-resolved standards when a BRS cultivar is selected, and the own-brand standards otherwise', async () => {
    // Fixtures: one non-BRS cultivar and one is_brs cultivar; useStandards
    // stubbed to return [{ name: 'Revestida' }]; getBrsStandards stubbed to
    // return [{ name: 'Podium' }, { name: 'Golden' }].
    // 1. Select the non-BRS cultivar, open the standard select: 'Revestida' present, 'Podium' absent.
    // 2. Select the BRS cultivar, reopen: 'Podium' and 'Golden' present, 'Revestida' absent.
})
```

Fill in the interactions using the file's existing select helpers rather than inventing new ones.

- [x] **Step 7: Run it to verify it fails**

Run: `cd app && npm test -- SPVCalculator`
Expected: FAIL — the dropdown shows the own-brand standards for both cultivars.

- [x] **Step 8: Fetch and switch in the hook**

In `useSpvCalculator.ts`, add state for the BRS standards and an effect that fetches them when the selected cultivar is BRS. The selected cultivar is already derivable from `form.cultivarName` and `cultivars`:

```ts
  const selectedCultivar = cultivars.find((c: CultivarResponse) => c.name === form.cultivarName);
  const isBrsCultivar = selectedCultivar?.is_brs ?? false;
  const [brsStandards, setBrsStandards] = useState<StandardWithPms[]>([]);

  useEffect(() => {
    if (!isBrsCultivar) return;
    let cancelled = false;
    getBrsStandards(sessionBrandId)
      .then((data) => { if (!cancelled) setBrsStandards(data); })
      .catch((e) => {
        if (e instanceof SessionExpiredError) throw e;
        console.error('[useSPVCalculator] BRS standards fetch failed:', e);
        if (!cancelled) setBrsStandards([]);
      });
    return () => { cancelled = true; };
  }, [isBrsCultivar, sessionBrandId]);

  const activeStandards = isBrsCultivar ? brsStandards : standards;
```

`sessionBrandId` comes from `useAuth()`'s `brand?.id ?? ''`, the same way `useStandards.ts` obtains it.

Return `activeStandards` as `standards` from the hook so every existing consumer (`SPVCalculator`, `SPVResult`, `GeneratePdfDialog`, `calculateResults`, `isCustomStandard`) picks up the switch with no further change. Keep the internal name distinct from the raw `standards` so the two are not confused.

- [x] **Step 9: Run the tests to verify they pass**

Run: `cd app && npm test -- SPVCalculator brsApi`
Expected: PASS.

- [x] **Step 10: Run the full verification**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass.

- [x] **Step 11: Verify end to end against a real backend**

Consult the `run-sator` skill first, then in a single shell invocation: start the stack, log into `app` as a brand *without* `can_sell_brs`, select a BRS cultivar, confirm the standards dropdown shows the default brand's standards (Podium/Golden) and the generated PDF carries your own partner logo beside the Ponto Alto brand logo — then `./run down` in the same invocation.

- [x] **Step 12: Commit**

```bash
git add app/src
git commit -m "feat(app): scope calculator standards to the resolved BRS brand"
```

---

## Step 11 result — verified 2026-08-02

Run against the local stack (`./run up` + Firefox/Playwright), logged into `app`
as brand code `3190` ("Task12 Brand B", `can_sell_brs = false`). The local DB had
no BRS-licensed brand at all, so the scenario was seeded first: "Smoke Brand
Renamed" (code `1111`, a *different* partner, so the two logos are
distinguishable) became the default BRS brand, with two new standards — Podium
(PMS 33.5 for the BRS cultivar) and Golden (41.2).

**Verified:**

- `GET /standards/brs` as the unlicensed brand returns the *default* brand's
  standards — Podium, Golden, Grafitada, Revestida — and not its own
  ("PMS Beta Renamed").
- Selecting the BRS cultivar in the calculator swaps the standard dropdown to
  exactly those, and the own-brand standard disappears from it.
- Switching to the BRS cultivar clears the previously selected standard, which
  is Task 3's reset behaving correctly (the field re-renders as "Required").
- Picking Podium auto-fills TSW to 33.5 g — the seeded PMS, so the resolved
  brand's data is what actually reaches the calculation.
- The PDF dialog states "This is a restricted BRS cultivar. The report will be
  issued under the Smoke Brand Renamed brand."
- Generating the report fetches **both** logos: the resolved BRS brand's
  (`api-uploads/08e00859…`) and the session's own
  (`api-uploads/7236b029…`) — the own-partner logo is not dropped.

**Not verified:** the rendered PDF's visual layout — the pdf.js preview did not
finish painting inside the harness's timeout, so logo *placement* rests on
`GeneratePDFDialog.test.tsx` and the watermark unit tests, not on this run.

**Unrelated defect found while doing this** — see the navigation program spec's
P1 section: `app` fetches `/cultivars` while still on the sign-in page, gets
`401`, and nothing refetches once the session cookie lands. On a first-ever
login the cultivar dropdown is empty until a manual reload.
