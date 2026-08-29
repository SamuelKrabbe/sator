# Brand-Owned Standards and BRS-Restricted Cultivars

**Date:** 2026-07-26
**Status:** Design approved. Plans written:
`docs/superpowers/plans/2026-07-26-brand-standards.md` and
`docs/superpowers/plans/2026-07-26-brs-restricted-cultivars.md`.

Two independent changes, specified together because both touch the cultivar
payload and the PDF: brand-owned standards, and BRS restriction. Build them in
either order. Only standards is breaking — it removes two fields and so needs
the API major bump. BRS only adds fields.

## Problem — standards

Today a "standard" is not an entity. It is two fixed columns on the `cultivars`
table, `pms_podium` and `pms_golden`, plus a closed TypeScript union
`'podium' | 'golden' | 'other'` in the customer app. Podium and Golden are
global: every partner brand sees the same two names and the same two PMS
(Peso de Mil Sementes) values for a given cultivar.

The business has changed. Podium and Golden are names owned by our own brand
alone. Each partner brand must have its own standards — at least one, in
practice two, commonly called "Revestida" and "Grafitada" but renameable to
whatever the brand uses. Two brands may use the same name without any
relationship between them, and their PMS values for the same cultivar may
differ.

Cultivars remain global and shared by all brands. Only PMS becomes
brand-specific.

## Problem — BRS restriction

Some cultivars are BRS, developed by EMBRAPA, and not every brand is licensed
to sell them. Any brand may calculate with them freely, but a PDF report for a
BRS cultivar must warn the user and must carry the watermark of a brand that is
licensed to sell it, rather than the user's own.

Today the PDF watermark is a fixed stacked pair: the logged-in brand's partner
logo above the brand's own logo.

## Requirements — standards

1. A standard belongs to one partner brand and carries a free-text name.
2. Names are not globally unique. Many brands may each have a "Revestida".
3. PMS is a value per (cultivar, standard) pair.
4. Two brands may deliberately share one set of PMS values. Correcting a value
   then corrects it for every brand sharing it.
5. Renaming a standard affects only that brand, even when its PMS values are
   shared.
6. An admin can copy another standard's PMS values as a one-time bulk fill,
   producing independent values that diverge freely from then on.
7. Deleting a brand must not remove standards other brands still depend on.
8. In the customer app, a standard with no PMS recorded for the selected
   cultivar is still selectable; the user types the PMS manually.
9. The customer app keeps its existing "Other" option, which is free PMS entry
   with no standard attached.
10. Only Sator staff use the admin app. Partner brands authenticate only into
    the customer app via their four-digit brand code, and never manage their own
    standards.

## Requirements — BRS restriction

11. A cultivar can be marked BRS. The admin sets this explicitly, but typing a
    name beginning with "BRS" pre-ticks it as a convenience.
12. Every brand can calculate with a BRS cultivar. The restriction applies only
    at report time.
13. Generating a PDF for a BRS cultivar warns the user that the cultivar is
    restricted and names the brand that will appear in the watermark.
14. The watermark brand is resolved automatically, never chosen by the user. If
    the logged-in brand is licensed to sell BRS, it watermarks with itself;
    otherwise a designated default licensed brand is used.
15. The BRS watermark replaces the user's own, rather than being added to it.

## Model — standards

The insight that resolves requirements 4 and 5 — which appear contradictory —
is that names and values are separate concerns. **Names are private to a brand.
PMS values are shareable.** So the shared thing is the matrix of values, not
the standard.

```sql
pms_sets (
  id, created_by, updated_by, created_at, updated_at
)

pms_set_values (
  pms_set_id  FK -> pms_sets(id)   ON DELETE CASCADE,
  cultivar_id FK -> cultivars(id)  ON DELETE CASCADE,
  pms NUMERIC(10,3) NOT NULL,
  created_at, updated_at,
  PRIMARY KEY (pms_set_id, cultivar_id)
)

brand_standards (
  id,
  partner_brand_id FK -> partner_brands(id) ON DELETE CASCADE,
  pms_set_id       FK -> pms_sets(id)       ON DELETE RESTRICT,
  name TEXT NOT NULL,
  created_by, updated_by, created_at, updated_at,
  UNIQUE (partner_brand_id, name)
)
```

A standard as the admin thinks of it — "Acme's Revestida" — is one
`brand_standards` row. Two brands sharing values are two rows pointing at one
`pms_set_id`. Renaming touches only `brand_standards.name`, so it cannot leak
across brands.

`pms_sets` carries no name and is never shown to the admin. It exists so that
`brand_standards.pms_set_id` has a referential target and so a standard with no
PMS filled in yet is representable. In the UI a matrix is identified by who
uses it, derived from its links.

An absent `pms_set_values` row means "not recorded", which drives requirement 8.
There is no sentinel zero.

### Lifecycle rules

`ON DELETE RESTRICT` on `pms_set_id` is a safety net against a matrix
disappearing from under a live standard. Nothing in the API deletes a
`pms_sets` row directly; sets are only ever removed as a consequence of the
last standard referencing them going away.

Deleting a standard, and deleting a partner brand (which cascades its
`brand_standards` rows), both run the same cleanup inside the same
transaction: any `pms_sets` row left with no referencing standard is deleted,
taking its values with it via cascade. A shared matrix survives, because other
standards still reference it. This satisfies requirement 7 with no
ownership-transfer logic, and prevents an accumulation of orphan matrices that
would otherwise be invisible in a UI that never shows sets.

### Rejected alternatives

**Standard owned by a brand, with an `owner_brand_id` and a borrow permission.**
Ownership would only carry meaning if brands edited their own standards, and
they do not — only Sator staff use the admin app. Deleting an owner brand would
have required reassigning ownership purely to avoid breaking borrowers, which
is the tell that the field modelled nothing.

**A single `standards` table with `brand_standards.display_name` as a nullable
override.** One column cheaper, but every query and screen needs
`COALESCE(display_name, name)`, and two names per standard invites confusion
about which one wins where.

**JSONB blob of cultivar-to-PMS on the standard.** Removes a table but kills
per-cultivar querying and indexing, and makes sharing unexpressible.

### Types

`pms` becomes `NUMERIC(10,3)`, replacing today's `TEXT NOT NULL DEFAULT '0.0'`.
Exact decimal, no binary rounding, and ordering works — under `TEXT`,
`'9.5' < '80'` is false and every arithmetic use needs a parse. sqlc maps this to
`pgtype.Numeric`; the DTO layer converts to and from a JSON number, so no
client parses strings.

## Model — BRS restriction

```sql
ALTER TABLE cultivars
  ADD COLUMN is_brs BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE partner_brands
  ADD COLUMN can_sell_brs         BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN is_default_brs_brand BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT default_brs_brand_must_sell_brs
    CHECK (NOT is_default_brs_brand OR can_sell_brs);

CREATE UNIQUE INDEX one_default_brs_brand
  ON partner_brands (is_default_brs_brand) WHERE is_default_brs_brand;
```

`is_brs` is an explicit admin decision, not derived from the name. Deriving it
from a "BRS" prefix would silently misclassify any cultivar that breaks the
convention in either direction, and the consequence is a legally sensitive
report going out unwatermarked. The prefix only drives a UI convenience.

Two flags rather than one because the rule in requirement 14 has two roles. The
system must know which brands may watermark a BRS report at all
(`can_sell_brs`, true for both Ponto Alto and Nova Safra) and which single one
catches everybody else (`is_default_brs_brand`, true for Ponto Alto). The
partial unique index makes "exactly one default" a database guarantee, and the
check constraint stops a default that is not itself licensed. Hardcoding the two
brand IDs was rejected: authorization changes are a business event and would
otherwise need a redeploy.

Resolution, computed on the server for the logged-in brand:

1. The logged-in brand has `can_sell_brs` — it watermarks with itself.
2. Otherwise the brand holding `is_default_brs_brand`.

Because the licensed brands belong to the owner partner, replacing the
watermark replaces both halves of the stacked pair: the resolved brand's partner
logo above the resolved brand's own logo.

If no brand holds `is_default_brs_brand`, resolution fails. The customer app
then blocks PDF generation for BRS cultivars with an explanatory message rather
than falling back to the user's own watermark, because emitting an
incorrectly-attributed BRS report is the exact risk this feature exists to
prevent.

## Migration

Every brand currently depends on the global `pms_podium` / `pms_golden` columns,
so migration must leave each brand with working data on deploy.

For each existing partner brand, create two standards, each with its own
`pms_set` — copies, not links, so brands can diverge immediately:

- Our own brand: `Podium` and `Golden`.
- Every other brand: `Revestida` and `Grafitada`, values taken from the old
  podium and golden columns respectively.

Then drop `cultivars.pms_podium` and `cultivars.pms_golden`.

Old values of `'0.0'` are skipped rather than copied. Absent now means "user
types it manually"; a copied zero would silently produce a garbage calculation.

This is a breaking change to the cultivar response shape, so it requires
`./bump-version.sh major`, giving a new `/api/v{major}` prefix and a coordinated
redeploy of both frontends.

For BRS, backfill `is_brs = true` where the cultivar name matches `BRS%`
case-insensitively, then set `can_sell_brs` on Ponto Alto and Nova Safra and
`is_default_brs_brand` on Ponto Alto, matched by name within the Basso Pancotte
partner. Both backfills are one-time guesses at production data and must be
verified in the admin after deploy — the name match is exactly the heuristic the
model deliberately avoids relying on at runtime.

## API

New Go domain `internal/standard/`, following the existing
handler/service/model+mapper/dto layering. Standards management is authorized
exactly like the partner and brand endpoints it sits alongside; it introduces no
new role or permission.

### Admin, staff auth

```
GET    /partner-brands/{id}/standards      list, each with the brands sharing its matrix
POST   /partner-brands/{id}/standards      {name, source, from_standard_id?}
PATCH  /standards/{id}                     {name?, detach?}
DELETE /standards/{id}
GET    /standards/{id}/pms                 every cultivar with its value; absent means unrecorded
PUT    /standards/{id}/pms/{cultivar_id}   upsert one value
DELETE /standards/{id}/pms/{cultivar_id}   clear one value
```

`source` carries the three creation choices:

- `empty` — new `pms_set` with no values.
- `copy` — new `pms_set` with values cloned from `from_standard_id`.
- `share` — reuse the `pms_set_id` of `from_standard_id`.

`from_standard_id` may name any standard in the system, including one belonging
to a different partner organisation. The admin is Sator staff and decides;
there is no gate.

`PATCH` accepts `name`, `detach`, or both. Sending both is what the rename
dialog does when the admin chooses to make the standard independent, and
applying them in a single transaction prevents a failure leaving a renamed but
unforked row. `detach` on a standard whose matrix is not shared is a no-op
rather than an error, so the client never has to check first.

`GET /standards/{id}/pms` returns every cultivar with its value for this
standard, unpaginated. `ListCultivars` is unpaginated too, and
`CultivarsTable.tsx` paginates and searches entirely client-side over the full
array, so the PMS screen matches that rather than introducing the codebase's
first server-side pagination. If the cultivar count ever makes that untenable,
both screens need changing together.

Writes follow the established pattern: pgx transaction, tx-scoped sqlc querier,
write, `events` row in the same transaction, commit, then SSE broadcast only
after the commit succeeds.

The SSE entity string is the literal `brand_standards`, covering both standard
rows and PMS value changes. Existing entities are plural table names —
`cultivars`, `partner_brands`, `users` — and the frontends compare against that
literal directly (`PartnersProvider.tsx:79-83`). The same string must appear in
both frontends' event providers. These are separately maintained literals with
no shared source, so a mismatch is silent.

New `my_errors` entries, each mapped in the `HTTPStatus` switch:

- standard not found — 404
- duplicate name within a brand — 409, from `UNIQUE(partner_brand_id, name)`
- source standard not found, when `copy` or `share` names a missing standard —
  404
- empty name, an unknown `source` value, `copy`/`share` with no
  `from_standard_id`, and a non-positive PMS — 400

### Customer app, brand-code auth

```
GET /standards    -> [{id, name, pms: {cultivar_id: value}}]
```

The brand comes from the session token, never a query parameter. One call
returns the brand's standards with their full matrices, because the offline
cache needs all of it and the payload is small — standards per brand times
cultivars. A brand with no standards returns an empty array, and the calculator
falls back to offering only "Other".

```
GET /brs-brand    -> {id, name, partner_logo_image_id, brand_logo_image_id}
```

Returns the watermark brand already resolved by the two rules for the logged-in
session, so the client renders rather than decides. 404 when no default is
configured and the session's brand is not licensed.

Both ids are `logo_image_id` values, from the resolved brand's partner row and
the brand row respectively, resolved to URLs through the existing
`GET /images/{id}/url` flow the PDF dialog already uses.

Existing endpoints gain fields rather than new routes: the cultivar payload in
both apps carries `is_brs`, and the admin's partner-brand create and update
accept `can_sell_brs` and `is_default_brs_brand`. Setting the default on one
brand clears it from the previous holder in the same transaction, since the
partial unique index would otherwise reject the write and force the admin to
unset the old one first.

## Admin UI

`pms_sets` is never surfaced; the admin never encounters the concept.

> **Amended after Task 8 shipped (addendum Task 8b):** this section
> originally read "No new top-level tab... Everything lives inside the
> existing Brands screen," reflecting the Brands screen as it existed when
> this spec was written (a `PartnerBrandFormDialog` edit dialog, no
> standalone page). A separate, later piece of work (unrelated to this
> plan) added a top-level Brands nav page (`admin/src/features/partners/components/BrandsGrid.tsx`)
> with a card grid and a partner-filter mechanism, mirroring the existing
> Partners→Brands link (`/brands?partner=<id>`). Task 8b moves the
> Standards CRUD out of the edit dialog into its own top-level Standards
> page, filterable by brand the same way, linked from each brand's card —
> see Task 8b in the plan for the exact mechanism. The bullets below are
> updated to match.

- Standards get their own top-level page, with a brand filter mirroring the
  Brands page's partner filter. Each brand's card gains a link that opens
  this page pre-filtered to that brand.
- Opening a standard shows the global cultivar list with a single PMS column.
  This is the table the admin already knows, with one column instead of two.
- **Add standard** asks for a name, then offers: start empty, copy PMS from
  another brand's standard, or share with it. The source picker searches across
  all brands and shows each candidate as name plus owning brand, since names
  repeat.
- A standard whose matrix is shared shows a badge naming the other brands.

Two edit surfaces with very different blast radius, which the UI must make
obvious:

- **Rename** — affects this brand only.
- **Edit PMS** — affects every brand on that matrix. The screen shows a banner
  naming them, and offers **Make independent**.

Renaming a standard whose matrix is shared opens a confirmation: keep sharing,
or make it independent. The default is keep sharing, since forking is the
destructive direction and a typo fix must not silently detach a brand from
future corrections.

A newly created partner brand starts with no standards. The business expects at
least one, usually two, but seeding defaults would guess at names the partner
has not chosen yet, and a database constraint cannot express "at least one"
without breaking brand creation itself. Instead the brand's page shows a
prompt while its Standards section is empty, and the customer app degrades to
"Other" only. Making this visible is the admin's cue, not the schema's job.

The Cultivars tab keeps working as today, minus its two PMS columns. PMS is no
longer a property of a cultivar.

The shared-with badge covers the case that matters, which is knowing who a
PMS edit will affect — the standards page's brand filter (added in Task 8b)
separately covers browsing by brand without going through the Brands page
each time.

The cultivar dialog gains an `is_brs` checkbox. Typing a name matching `BRS`
case-insensitively at the start ticks it automatically and shows an inline note
saying so, so the admin is never silently overridden. The autodetect stops
applying once the admin has toggled the checkbox by hand in that dialog session,
otherwise correcting a false positive would be impossible while still editing
the name.

The partner-brand form gains a `can_sell_brs` checkbox and, enabled only when
that is ticked, a "default BRS brand" toggle. The form states that turning it on
takes it away from whichever brand holds it now, and names that brand.

New i18n keys are needed in `admin/src/i18n/translations/{en,es,pt}.ts` for the
standards section title, the add and rename dialogs, the sharing badge and
banner, the make-independent action, the empty-state prompt, the BRS checkbox
and its autodetect note, and the two brand flags. The obsolete
`columnPmsPodium`, `columnPmsGolden`, `pmsPodiumLabel` and `pmsGoldenLabel` keys
are removed.

## Customer app

`spvCalculator.ts` widens `cultivarStandard` from the closed union to `string`,
holding a standard id, the literal `'other'`, or `''` when nothing is selected.
The field keeps its name so the change stays confined to the type. `getPMS()`
stops switching on literals and looks the id up in the fetched standards.

Requirement 8 needs care here. Today `getPMS` returns `0` for anything it cannot
resolve and `calculateResults` throws `PMS inválido` on a falsy value, so an
unrecorded PMS would surface as an error rather than a prompt. The lookup must
therefore fall back to `form.customPMS` when the standard has no value recorded
for the cultivar, which is the path `'other'` already takes. The distinction the
UI draws is only whether the PMS field is prefilled and read-only or empty and
editable; the calculation is identical either way.

The dropdown is built from the fetched standards plus "Other", removing the
hardcoded Podium and Golden options in `SPVCalculator.tsx`.

`pdf.ts` currently duplicates the same podium/golden ternary in two places. Both
become the standard's name, extracted into a single helper rather than fixed
twice.

Standard names do not go through i18n. They are data typed by an admin and
shown verbatim in all locales; a Brazilian partner's coating name must not be
machine-translated. Only the surrounding labels stay translated.

### BRS reports

The form holds one cultivar, so a report is restricted or it is not; there is no
mixed case to resolve.

When the selected cultivar has `is_brs`, `GeneratePdfDialog` shows a warning
before generation stating that the cultivar is restricted and naming the brand
that will appear in the watermark. It is informational — the user acknowledges,
never chooses. Translated in all three locales.

`WatermarkData` is then built from the resolved BRS brand instead of the session
brand, replacing both entries of the stacked pair. The existing per-watermark
fallback to a bundled static logo on image-load failure stays as a mechanism,
but its current fallbacks are hardcoded to `/logos/mhm/mhm_160.png` and
`/logos/basso/basso_160.png` (`pdf.ts:431-432`). On a BRS report an expired
presigned URL would therefore silently stamp the wrong brand — the precise
attribution this feature exists to guarantee. Fallbacks must follow the resolved
brand, or generation must fail rather than substitute.

If the cultivar is BRS and no watermark brand resolves, PDF generation is
disabled with an explanatory message. Every other calculator function stays
available.

### Offline

`DB_VERSION` bumps for one new object store holding standards with their PMS
values, and for the resolved BRS brand, which must be cached so that a
restricted report can still be generated offline. Cache-first render, then
background sync, matching the existing cultivar flow.

A brand whose standards change while no client is connected sees the change on
the next sync rather than as a live event. That is acceptable here: the sync is
what matters, not a notification.

A standard cached offline and since deleted is a stale-render case the existing
cultivar sync already has; it resolves on the next successful sync.

## Testing

Anything asserting real database behaviour — cascade cleanup, the partial unique
index, the check constraint, copy versus share — belongs in
`internal/server/integration_test.go`, which carries the `//go:build
integration` tag and needs a live postgres. Unit tests next to a service are
pure-function tests in this codebase (`cultivar/service_test.go` tests only
validators), and CI runs `go test -race ./...` without the integration tag, so
integration coverage must be run deliberately with
`go test -tags integration ./internal/server/`.

Go tests:

- copy, share, and detach each produce the correct `pms_set_id` — the one place
  where an error silently corrupts another brand's data
- renaming a shared standard leaves other brands' names untouched
- `detach` on an unshared standard is a no-op
- duplicate name within a brand is rejected
- deleting a standard removes its matrix only when no other standard references
  it
- deleting a partner brand leaves shared matrices intact for other brands, and
  removes unshared ones

Go tests for BRS:

- a licensed brand resolves to itself, an unlicensed one to the default
- resolution with no default configured returns 404 rather than a wrong brand
- setting the default on a second brand clears it from the first
- the check constraint rejects a default that cannot sell BRS

Migration tests:

- every pre-existing brand ends with exactly two standards
- no `'0.0'` value became a recorded zero
- brands do not share matrices after migration, so editing one leaves the others
  unchanged
- cultivars named `BRS%` are flagged and others are not

Frontend tests:

- `getPMS` lookup, including the missing-value case
- the calculator renders the logged-in brand's standards
- a brand with no standards renders "Other" alone
- a BRS cultivar warns before PDF generation and watermarks with the resolved
  brand, not the session brand
- a non-BRS cultivar watermarks with the session brand and shows no warning
- PDF generation is blocked when a BRS cultivar has no resolvable brand
- the cultivar dialog pre-ticks BRS on a `BRS` prefix and stops overriding once
  the admin toggles it manually
