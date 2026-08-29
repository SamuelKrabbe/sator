# BRS standards: prefetch, cache, and skip when licensed

Date: 2026-08-18
Status: approved for planning

## Problem

Selecting a BRS cultivar in `app/` blocks the standards dropdown on a live
`GET /standards/brs` round trip. Three things are wrong with that.

1. **It is slow every time.** The fetch is network-first by design
   (`app/src/features/standards/brsApi.ts:50`) and only starts once the user has
   already picked the cultivar, so the wait is fully in front of the user.
2. **It is pointless for a licensed brand.** `resolveBrsBrand`
   (`api/internal/partner_brands/service.go:391`) returns the *session brand
   itself* when `can_sell_brs` is true. A licensed brand therefore fetches, over
   the wire, the same rows `/standards` already cached in IndexedDB. The client
   cannot tell, because `AuthBrandResponse`
   (`api/internal/partner_brands/auth/dto.go:15`) does not carry the flag.
3. **The freshness story is broken and always was.** `brandVisibleEntities`
   (`api/internal/sse/service.go:18`) does not include `partner_brands`, so the
   refetch effect at `app/src/features/calculator/hooks/useSpvCalculator.ts:95`
   can never fire in `app/`. Its test passes because the test feeds the event
   directly. Nothing tells a brand session that its licence was revoked or that
   the default BRS holder moved.

## Goals

- A licensed brand never fetches BRS standards; it uses its own, already cached.
- An unlicensed brand has the default holder's standards cached before the user
  selects anything, and renders them from cache.
- Licence flips and default-holder moves reach live sessions, without widening
  what a brand session may observe.

## Non-goals

- Brand-scoped SSE event payloads. Events stay id-free refetch signals.
- Any change to how standards themselves are modelled or resolved server-side.
  `resolveBrsBrand` is already correct; only the client's use of it changes.

## Design

### 1. The licence flag reaches the client

`can_sell_brs` is added to the brand auth surface. Both sqlc rows behind it
(`GetPartnerBrandByCodeRow`, `GetPartnerBrandByIDRow`) already select the column,
so this is a mapper change with no `sqlc generate` and no migration.

- `AuthBrandModel` gains `CanSellBrs bool`.
- `AuthBrandResponse` gains `CanSellBrs bool \`json:"can_sell_brs"\``.
- `ToAuthBrandResponse` and both `From…RowToAuthBrandModel` mappers carry it.

It therefore lands on `POST /auth/brand/login` and `GET /auth/brand/me` at once.

On the client `AuthBrandResponse.can_sell_brs` is a **required** `boolean`. No
optional-field shim: the app has never been deployed to production, and a brand
cached under the old shape is cleared by signing in again.

### 2. Licence changes reach live sessions

Two new control frames on `EventService`, mirroring `RevokeSessions`
(`api/internal/sse/service.go:164`) exactly — a `refresh chan struct{}` of
capacity 1 per client, an unnumbered `session_refresh` frame, never persisted and
never replayed.

- `RefreshSessions(subjectType, subjectID string)` — the edited brand's own
  sessions. Called from `UpdatePartnerBrand` after commit, on every update, not
  only licence flips: it also repairs a stale cached brand name or logo.
- `RefreshAllSessions(subjectType string)` — every brand session. Called from
  `UpdatePartnerBrand` after commit **only** when the default BRS holder moved
  (`req.IsDefaultBrsBrand != nil && *req.IsDefaultBrsBrand`), because that
  changes which brand's standards every unlicensed brand should see.

`brandVisibleEntities` is deliberately **not** widened. A brand session is
reachable with a guessed 4-digit code, so it must not observe brand-management
activity; a payload-free control frame leaks nothing an attacker can use.

Both calls sit after `tx.Commit`, next to the existing `RevokeSessions` call, so
a signalled client can never race a transaction that still rolls back.

Ordering note: when a code change and a licence change land in the same update,
`RevokeSessions` and `RefreshSessions` both fire. The client acts on revocation
first — it navigates to sign-in, which unmounts everything the refresh would have
updated. No guard needed; the refresh is simply wasted.

**Known limit:** control frames are not replayed. A session offline during a flip
hears nothing, and catches up through the `getMe()` refresh on boot (below).
Same trade-off revocation already makes, documented in that comment.

### 3. Client: one provider owns standards

New `app/src/features/standards/context/StandardsProvider.tsx` (plus
`StandardsContext.ts`), mounted in `main.tsx` between `AuthProvider` and
`CultivarsProvider`. It absorbs the whole body of today's `useStandards`, which
becomes a context consumer. That collapses the two independent bootstraps and SSE
listeners that run today (`useSpvCalculator.ts:51` and `CultivarList.tsx:22`)
into one.

The provider owns:

- **Own standards** — unchanged logic: cache-first from the `standards` store,
  background reconcile, resync on the `brand_standards` SSE event.
- **BRS standards** — bootstrapped at boot, *only* when
  `brand.can_sell_brs !== true`. A licensed brand never touches the BRS store or
  the BRS endpoint.
- **Reconciliation** — `brand_standards` resyncs both legs (the event is not
  brand-scoped, so any brand's edit triggers it; that is already true today).
  A `session_refresh` frame resyncs the BRS leg and clears the `brs_brand` store.

Both legs are gated on `sessionBrandId`, like `CultivarsProvider`, or the first
run happens on `/sign-in` and 401s.

### 4. Client: cache-first BRS standards

`brsApi` is split along the same seam the own-standards leg already uses, rather
than hiding a revalidate inside the fetch: `getCachedBrsStandards(brandId)`
becomes exported, and `getBrsStandards(brandId)` stays the network call that
stamps and overwrites the store. The provider does cache-read, render, then sync
— so it actually observes the fresh rows, which a fire-and-forget revalidate
inside the API module would have swallowed.

`getBrsStandards` keeps its `brandId` parameter: it is what stamps the cache. The
offline fallback moves out of it and into the provider, which already holds the
cached list it read a moment earlier. `404 → []` and the `SessionExpiredError`
rethrow are unchanged.

The `brsApi.ts:50` comment currently justifies network-first on the grounds that
a cached copy may be resolved under a licence the brand no longer holds. That
reasoning is replaced, not deleted: the licence is now pushed to the client
through `session_refresh`, and the background revalidate closes the window on the
next boot. Offline, a stale copy is the only thing available anyway.

### 5. Client: the two consumers

`useSpvCalculator` loses `brsStandards` state, both effects and the request-id
ref. It reads both lists off the context and branches:

```
const canSellBrs = brand?.can_sell_brs === true;
const useBrs = isBrsCultivar && !canSellBrs;
const activeStandards = useBrs ? brsStandards : standards;
```

A licensed brand picking a BRS cultivar now renders instantly from IndexedDB with
zero requests.

`usePdfWatermark` gets a short-circuit of a different shape, because its contract
is wider than a logo URL: `GeneratePDFDialog.tsx:298` renders the licence warning
from `brsBrand.name`, and `brsUnavailable` (`usePdfWatermark.ts:100`) disables
Generate whenever `brsWatermarkData` is null. Falling through to the non-BRS path
would leave `brsBrand` null and block generation outright.

Instead the hook computes locally what the server already returns for a licensed
brand. `getBrsBrand` resolves through the same `resolveBrsBrand`, so for
`can_sell_brs` the resolved brand *is* the session brand; the short-circuit
synthesises it:

```
{ id: brand.id,
  name: brand.name,
  partner_logo_image_id: partner?.logo_image_id ?? '',
  brand_logo_image_id: brand.logo_image_id }
```

`getImageURL` then runs on `brand.logo_image_id` exactly as before — image URLs
are memoised in `lib/imageCache` — so `brsWatermarkData` is populated,
`brsUnavailable` stays false, and the warning names the session brand, which is
what it already names today. Behaviour is unchanged bit for bit; one network
round trip disappears.

The unlicensed path is untouched: it still resolves the holder through
`getBrsBrand`, and still refuses to generate without the licensed mark, which is
the compliance rule that hook exists to enforce.

### 6. Cleanups carried by this change

- Delete the dead `partner_brands` effect in `useSpvCalculator` and the test that
  feeds it a synthetic event.
- `clearSession` clears the `brs_brand` store alongside `standards` and
  `brs_standards` (`AuthProvider.tsx:61`). Harmless today because reads are
  brand-stamped, wrong as a matter of hygiene.
- `AuthProvider` calls `getMe()` once on mount when a cached brand exists, and
  on every `session_refresh` frame, writing the result through `setBrand`.
  `getMe` is currently dead code in `app/`; this is what keeps the licence flag,
  the brand name and the logo from ossifying at login.

## Data flow

Boot, unlicensed brand:

```
AuthProvider (cached brand) → getMe() refresh
        ↓ sessionBrandId
StandardsProvider
        ├─ own standards:  IndexedDB → render → revalidate
        └─ BRS standards:  IndexedDB → render → revalidate
```

Boot, licensed brand: the BRS leg does not run.

Staff toggles `can_sell_brs`:

```
UpdatePartnerBrand → commit → Broadcast(partner_brands, staff only)
                            → RefreshSessions(partner_brand, brandID)
                                    ↓ session_refresh
                            EventsProvider.refreshAt
                                    ↓
                    AuthProvider getMe()   StandardsProvider resync BRS
```

## Error handling

- A failed BRS revalidate keeps the cached list and surfaces through the existing
  `standardsError`, never a silent empty list — the current test guarding that
  distinction stays.
- `getMe()` returning null means the session is gone; `clearSession` already
  covers that path through `SessionExpiredError`.
- A `404` from `/standards/brs` stays an empty dropdown falling through to the
  custom-PMS option, not an error.

## Testing

Go:
- Mapper unit test: `can_sell_brs` survives both `From…Row` mappers and
  `ToAuthBrandResponse`.
- SSE unit test: `RefreshSessions` reaches only the matching subject;
  `RefreshAllSessions` reaches every brand session and no staff session.
- Integration: login response carries the field; a `can_sell_brs` update emits
  the frame.

Vitest (`app/`):
- `StandardsProvider`: BRS leg skipped when licensed, run when not; both legs
  resync on `brand_standards`; BRS leg resyncs on `session_refresh`.
- `brsApi`: a brand mismatch is a cache miss; the network call stamps and
  overwrites the store.
- `useSpvCalculator`: licensed brand + BRS cultivar makes no BRS call and uses
  own standards.
- `usePdfWatermark`: licensed brand + BRS report calls no `getBrsBrand`, and
  still yields a non-null `brsWatermarkData`, `brsUnavailable === false`, and a
  `brsBrand` naming the session brand — the regression that would otherwise
  disable Generate for every licensed brand.

jsdom is adequate throughout — no layers, portals, stacking or paint order are
involved.

Manual, Chromium via the `playwright-chromium` skill: sign in as the BRS default
brand, pick a BRS cultivar, confirm no `/standards/brs` request in the network
panel and that the dropdown fills without a spinner. Then sign in as an
unlicensed brand and confirm the dropdown fills from cache on a second visit.

## Versioning

Additive field, additive control frame, no route prefix change: not breaking.
`./bump-version.sh minor` when the change lands.

## Files

API:
- `internal/partner_brands/auth/{model,dto,mapper}.go`
- `internal/partner_brands/service.go` (two post-commit calls)
- `internal/sse/service.go` (`refresh` channel, two methods, one frame)

app:
- `src/features/partners/types/partnerBrands.ts`
- `src/features/auth/context/AuthProvider.tsx`
- `src/features/events/{context/EventsProvider.tsx,context/EventsContext.ts,types/events.ts}`
- `src/features/standards/{context/StandardsProvider.tsx,context/StandardsContext.ts,useStandards.ts,brsApi.ts,index.ts}`
- `src/features/calculator/hooks/{useSpvCalculator.ts,usePdfWatermark.ts}`
- `src/main.tsx`

Docs: `docs/STATUS.md` and `docs/HANDOFF.md` where they describe the BRS standards
path and the SSE frames.
