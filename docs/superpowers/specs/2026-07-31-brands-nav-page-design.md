# Brands as a Top-Level Nav Page

## Problem

Brand management currently lives nested three levels deep inside the Partners page: `PartnersGrid` → `PartnerBrandsDialog` (a partner's brand list, modal) → `PartnerBrandFormDialog` (create/edit a brand, modal-on-modal) → `StandardsSection` (PMS/standards management, embedded in that same modal). Since the brand-standards work (Task 8) added a full standards management UI into that innermost dialog, brands now carry too much surface area to be comfortable as a dialog nested inside another dialog.

Brands should be a first-class entity with their own nav tab, listed globally across all partners, with partner selection happening explicitly at creation time rather than being implied by "which partner's dialog you happened to open."

## Requirements

- New top-level nav item "Brands" → `/brands`, consistent with how Partners/Cultivars/Users already work (global list + search, not a context-scoped picker).
- The brands list shows every brand across every partner in one grid, with each card showing which partner it belongs to (logo + name).
- Search matches brand name, brand code, or partner name.
- A partner filter (dropdown) narrows the grid to one partner; defaults to "all partners".
- Creating a brand requires explicitly picking its partner in the form (no more implicit `selectedPartnerId` from a parent dialog).
- Editing a brand does not allow changing its partner (the backend has no support for reassigning `partner_id`, and there's no product need for it here).
- The existing brand fields, BRS toggles, and embedded `StandardsSection` (PMS/standards management) carry over unchanged into the new page's form.
- The "Brands" icon button on a partner card in `PartnersGrid` becomes a link into `/brands` pre-filtered to that partner, instead of opening a dialog.
- No change to the brand data model, brand creation/update semantics, or the standards feature itself — this is purely a navigation/composition change plus one new read endpoint.

## Non-goals

- Reassigning a brand's partner after creation.
- Any change to `internal/standards` or the `StandardsSection`/PMS UI.
- Any change to the customer-facing `app/`.

## Backend — one new read endpoint

`sqlc.ListPartnerBrands()` (in `internal/db/sqlc/partner_brands.sql.go`) already exists, already joins the logo image, already orders by name — and is currently dead code, generated from a query no handler calls. No migration or `sqlc generate` needed.

Add:
- `PartnerBrandService.ListAllPartnerBrands(ctx) ([]PartnerBrandModel, error)` — thin wrapper around `s.q.ListPartnerBrands(ctx)`.
- `partnerbrands.FromListAllRows(rows []sqlc.ListPartnerBrandsRow) []PartnerBrandModel` — mapper analogous to the existing `FromListRows` (which handles `ListPartnerBrandsByPartnerIDRow`); same field set, different generated row type.
- `PartnerBrandHandler.ListAllPartnerBrands(w, r)` — calls the service, writes `ToResponses(brands)` (same `PartnerBrandResponse` shape used everywhere else).
- Route: `GET /partnerbrands` → `staffOnly(partnerBrandsHandler.ListAllPartnerBrands)` in `internal/server/routes.go`, alongside the other `/partnerbrands/*` routes.

The response carries `partner_id` per brand but no partner name/logo — the admin app already has the full partners list loaded (`usePartners().partners`) and cross-references by `partner_id` client-side, avoiding a server-side join.

## Admin data layer

Mostly reusing code that already exists but is unused:

- `features/partners/api/partnerBrands.ts`: add `getAllPartnerBrands(): Promise<PartnerBrand[]>` → `GET /partnerbrands`.
- `features/partners/storage/partnerBrandsStorage.ts`: `listCachedPartnerBrands()` and `deleteCachedPartnerBrands()` already exist and are unused — wire them into the repository.
- `features/partners/repository.ts`: add `getCachedAllBrands` (→ `listCachedPartnerBrands`) and `syncAllBrandsWithServer` (→ `getAllPartnerBrands`, clear+recache), following the same cache-then-sync shape as `syncPartnersWithServer`.

### `PartnersContext` / `PartnersProvider` changes

Replace the partner-scoped brand state with global brand state:

- Remove: `selectedPartnerId`, `setSelectedPartnerId`, the "load brands for the selected partner" effect, and `isBrandsLoading`'s scoped variant.
- Add: `allBrands: PartnerBrand[]`, loaded once at boot (cache-first, then background sync) the same way `partners` is loaded today, and re-synced on `lastEvent.entity === "partner_brands"` (this check no longer needs a `selectedPartnerId` guard since the list isn't scoped anymore).
- `createBrand(data: CreatePartnerBrandRequest & { partner_id: string })` — now takes the partner explicitly instead of closing over `selectedPartnerId`. `CreatePartnerBrandRequest` already doesn't carry `partner_id` (it's a path param today via `POST /partners/{id}/brands`); the context method takes it as a sibling argument and passes it through to `PartnersRepository.createPartnerBrand(partnerId, data)`, which already accepts it as its first parameter — no repository signature change needed here.
- `updateBrand`/`removeBrand` are unchanged (already operate by brand ID, never needed `selectedPartnerId`).

This is a moderate rewrite of `PartnersProvider.tsx`'s brand-related state but not a new pattern — it collapses to the same shape as the existing `partners` state (global list, cache-first boot, SSE-driven resync).

## New page: `BrandsGrid.tsx`

New file `features/partners/components/BrandsGrid.tsx`, structurally mirroring `PartnersGrid.tsx`:

- Header + search bar + "Add brand" button + paginated card grid, same visual language (cards, logo tile, status/BRS badges, edit/delete icon row) as `PartnersGrid`.
- Each card additionally shows a small partner logo + name (cross-referenced from `usePartners().partners` by `partner_id`), since brands are no longer viewed in a partner-scoped context.
- Partner filter: a `<select>`/menu above the grid, options built from `partners`, defaulting to "All partners".
- On mount, reads `?partner=<id>` from the URL (`useSearchParams`) and applies it as the initial filter value; changing the filter updates the URL param in place (so the pre-filtered link from `PartnersGrid` works, and the filter state survives a refresh/share).
- Search input filters the (possibly partner-narrowed) list by brand name, brand code, or partner name.
- "Add brand" and each card's edit action open `PartnerBrandFormDialog` (moved here from `PartnerBrandsDialog`, unchanged otherwise except for the new partner field described below).
- Delete keeps the existing two-click confirm pattern used elsewhere in this app.

## `PartnerBrandFormDialog` changes

- New required field: a partner `<Select>` populated from `usePartners().partners` (all partners, active and inactive — consistent with `PartnersGrid` itself not hiding inactive partners).
- Create mode: defaults to the Brands page's current partner filter if one is set (passed in as a prop), otherwise empty and required — submit stays disabled until a partner is chosen, following the existing `isValid` pattern.
- Edit mode: the partner field is shown but disabled/locked to the brand's existing `partner_id` — there's no `PartnerID` on `PartnerBrandUpdateRequest` and no product need to reassign a brand's partner.
- Everything else (name, code + suggest, logo upload, `can_sell_brs`, `is_default_brs_brand`, embedded `StandardsSection` in edit mode) is unchanged.

## `PartnersGrid.tsx` changes

- Remove `PartnerBrandsDialog` usage entirely; delete `features/partners/components/PartnerBrandsDialog.tsx` (dead code once brands live on their own page).
- The "Brands" icon button (`LuTags`) on each partner card now calls `navigate(`/brands?partner=${partner.id}`)` instead of opening the dialog.

## Nav, routes, i18n

- `constants/navigation.ts`: add `{ labelKey: "nav.brands", path: "/brands", icon: LuTags, section: "management" }`, placed right after the Partners entry.
- `App.tsx`: add `<Route path="/brands" element={<BrandsGrid />} />` inside the existing protected `Layout` routes.
- `MobileNav.tsx` renders every `NAV_ITEMS` entry unfiltered (no section-based subset), so the new tab appears there automatically as a 5th evenly-spaced icon — no mobile-nav code change needed.
- i18n: new `nav.brands` key plus a `brands.*` namespace (page title, search placeholder, partner-filter label + "all partners" option, empty state, add button, per-card partner-badge label) in `en`/`es`/`pt`. Existing `partnersBrandFormDialog.*` and `partnersBrandsDialog.*` toast/error keys are reused as-is for the form's create/update/delete/code-in-use messaging; only the new partner-select field needs a couple of new keys (label + required-validation message) under `partnersBrandFormDialog.*`.

## Testing

- Backend: unit test for `ListAllPartnerBrands` service method (thin wrapper, but confirm mapper field-for-field parity with `FromListRows`); handler test asserting the route is staff-only and returns the same response shape as the per-partner list endpoint.
- Admin: update/replace the existing brand-related tests that assumed `selectedPartnerId`-scoped state; add a test for `BrandsGrid`'s search-by-partner-name and partner-filter-dropdown behavior, and for the `?partner=` URL round-trip. Existing `PartnersGrid.test.tsx` needs updating for the removed "Brands" dialog interaction (now a navigation).

## Out of scope for this change

This is independent of the paused brand-standards SDD plan (`docs/superpowers/plans/2026-07-26-brand-standards.md`, currently between Task 8's review and Task 9). It touches `PartnerBrandFormDialog.tsx`, which Task 8 also touched, but not the standards feature itself. This work should land and be reviewed on its own before the SDD plan resumes at Task 8's review step.
