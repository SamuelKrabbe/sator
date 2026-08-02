# BRS restricted-sell flow: PDF logo + standards scoping

Date: 2026-08-01

## Background

Sator already has a BRS (EMBRAPA-restricted cultivar) licensing model:

- `partner_brands.can_sell_brs` — is this brand licensed to sell BRS cultivars.
- `partner_brands.is_default_brs_brand` — the single fallback brand used when the
  session's own brand isn't licensed (currently seeded as "Ponto Alto").
- `PartnerBrandService.ResolveBrsBrandForSession(brandID)` — returns the session's
  own brand if `can_sell_brs`, else the default brand. Used today only to pick
  whose logos watermark a BRS PDF (`GET /partner-brands/brs-brand`).
- `GET /standards` — always returns the session's own brand's standards,
  regardless of the selected cultivar. Not BRS-aware at all today.

Two bugs against the intended behavior:

1. The PDF watermark currently swaps **both** the partner logo and the brand
   logo to the resolved brand's values when unlicensed — so an unlicensed
   user's own partner identity disappears entirely, replaced by Ponto Alto's
   owning partner too. Only the brand logo should swap.
2. The standards dropdown never accounts for BRS at all — an unlicensed user
   selecting a BRS cultivar still sees their own brand's standards, which
   don't apply to a cultivar they can't sell under their own name.

## Goals

1. On a BRS PDF: partner logo is always the session's own partner. Brand logo
   is the resolved BRS brand's (own brand's logo if licensed, default
   brand's — Ponto Alto's — if not). A failed brand-logo load aborts PDF
   generation entirely; a failed partner-logo load falls back to the existing
   bundled static logos, same as any non-BRS report.
2. When the selected cultivar `is_brs`, the standards dropdown shows the
   *resolved* BRS brand's standards (own brand's if licensed, default
   brand's if not) — the same resolution already used for the logo. When
   the selected cultivar is not BRS, the dropdown shows the session's own
   brand's standards, unchanged from today.

## Non-goals

- No change to `can_sell_brs`/`is_default_brs_brand` admin management UI.
- No change to how staff create/edit standards.
- Not addressing the general standards CRUD/sharing model.

## Design

### Backend

New endpoint `GET /standards/brs` (`brandOnly`, same auth tier as `GET
/standards` and `GET /brs-brand`):

- Resolves the BRS brand for the session via the existing
  `PartnerBrandService.ResolveBrsBrandForSession(sessionBrandID)` — no new
  resolution logic, this is the same function the logo endpoint already
  uses.
- Calls `StandardService.ListStandardsWithPmsForBrand(resolvedBrandID)` and
  returns the result in the same shape as `GET /standards`.
- If no default brand is configured and the session isn't licensed, returns
  `ErrNoBrsBrandConfigured` (already mapped in `my_errors`/`HTTPStatus`) —
  the frontend treats this as "no BRS standards available," not a hard
  error (see Frontend below).

No changes to `GET /brs-brand` or `ResolveBrsBrandForSession` — they're
reused as-is.

### Frontend (`app/`)

**PDF watermark** (`GeneratePDFDialog.tsx`, `lib/pdf/watermark.ts`,
`lib/pdf/pdf.ts`):

- Partner logo: sourced the same way for BRS and non-BRS reports — the
  session's own partner (`getPartnerByID(brand.partner_id)` →
  `logo_image_id`). The BRS-resolved brand's `partner_logo_image_id` field
  is no longer read by this flow (the API still returns it; simply unused
  here).
- Brand logo: unchanged mechanism — `isBrs ? brsWatermarkData.brand_logo_image_id
  : brand.logo_image_id`.
- Fallback behavior split: partner-logo load failure uses
  `BUNDLED_WATERMARK_FALLBACKS` like any report. Brand-logo load failure
  keeps today's `watermarkFallbacks = { brandLogo: null }` behavior for BRS
  reports specifically — `buildPdfDocument` returns `null` (generation
  aborted) rather than proceeding with a missing/wrong brand logo.
- `brsErrorMessageKey`/pre-resolution effect in `GeneratePDFDialog.tsx`
  updates accordingly: `unconfigured` (no resolvable brand) and
  `logo-failed` now specifically mean "the resolved brand's logo failed,"
  not "either logo failed" — partner-logo failures no longer produce an
  error state at all, since they now degrade the same way non-BRS reports
  always have.

**Standards dropdown** (`features/standards/` or a small new module,
`useSPVCalculator.ts`):

- New `getBrsStandards(sessionBrandId)`, mirroring `features/brs/api.ts`'s
  `getBrsBrand` exactly — **not** `useStandards`'s cache-first/background-sync/
  SSE pattern. That distinction is deliberate: `getBrsBrand` is network-first
  (always hits `GET /brs-brand` fresh, IndexedDB only as an offline
  fallback, no SSE listener at all) precisely because it's re-invoked on
  every BRS cultivar selection rather than held in state — there's no
  staleness window to patch over. The new BRS-standards fetch is used the
  same way, so it should be network-first too. It also avoids a real gap a
  cache-first+SSE design would hit: flipping a brand's `can_sell_brs`
  broadcasts a `partner_brands` SSE event, not `brand_standards` — a
  listener watching only `brand_standards` (like `useStandards`'s) would
  miss license changes entirely and keep serving stale-license standards.
  Network-first sidesteps that by never trusting a cached result while
  online.
- IndexedDB cache stamped `sessionBrandId`, same cache-miss-on-mismatch rule
  as `features/brs/api.ts` and CLAUDE.md's brand-scoped-cache pattern —
  used only as the offline fallback, not for cache-first rendering.
- In `useSPVCalculator`: derive `selectedCultivar` from `form.cultivarName` +
  `cultivars` (same lookup `SPVCalculator.tsx` already does). When it
  changes to a BRS cultivar, fetch `getBrsStandards(sessionBrandId)`
  (mirroring the `useEffect` in `GeneratePDFDialog.tsx` that already
  pre-resolves the BRS brand the same way, on the same trigger). Compute:
  ```
  standards = selectedCultivar?.is_brs ? brsStandards : ownStandards
  ```
  `ownStandards` (`useStandards()`) keeps running unconditionally as today;
  the BRS fetch only fires when actually needed, not on every mount.
- If `GET /standards/brs` returns `ErrNoBrsBrandConfigured` (or the fetch
  fails offline with no matching cache), `brsStandards` is `[]` — the
  dropdown falls back to only the existing "Other" custom-PMS option. No
  new error UI; this is a real, already-handled case (`isCustomStandard`)
  for "no matching standard for this cultivar." In practice this mirrors
  the logo side's `unconfigured` state, since both now resolve through the
  same `ResolveBrsBrandForSession` — if no default brand is configured, PDF
  generation is already blocked by the existing logo-side check before the
  user gets far enough to notice the standards dropdown is empty too.

### Error handling / edge cases

- Switching the selected cultivar between BRS and non-BRS while a standard
  is already selected: no new reset logic needed. If the previously
  selected standard id doesn't exist in the newly-active list, the select
  simply shows no match (existing behavior for any cultivar swap today);
  if it does exist but has no recorded PMS for the new cultivar,
  `isCustomStandard` already routes to the custom-PMS input.
- `GET /standards/brs` failure (online, non-404) is not swallowed silently —
  same `console.error` + surfaced-error-state treatment
  `GeneratePDFDialog.tsx`'s existing BRS-resolution effect already uses for
  the logo fetch, applied to the new effect in `useSPVCalculator` (local
  component/hook state, not a separate persistent hook with its own error
  field like `useStandards`).

## Testing

- Backend: unit test for the new handler covering licensed (own standards
  returned), unlicensed-with-default (default brand's standards returned),
  and unlicensed-no-default (`ErrNoBrsBrandConfigured`) cases — mirrors
  existing `ResolveBrsBrandForSession` test coverage in
  `partner_brands/service_test.go`/`brs_test.go`.
- Frontend: extend `GeneratePDFDialog.test.tsx` for the split fallback
  behavior (partner-logo failure no longer blocks; brand-logo failure
  still blocks). New test for `useBrsStandards`/the calculator's standard
  selection switching between BRS and non-BRS cultivars.
