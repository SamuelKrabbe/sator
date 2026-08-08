# Partner status, cultivar species, and four fixes — design

Approved 2026-08-08. Six items Samuel found in the browser after P4 closed.
Runs **before** P4.5 (Material icon sweep) and P5: five of the six are
correctness bugs, and the sixth (`species`) is a schema change that P5's
component sweep would otherwise have to redo in the cultivar select.

Companion program context: `CLAUDE.md`'s CURRENT PROGRAM block. This spec does
not change the P0–P6 ordering; it inserts itself as a bugfix batch ahead of
P4.5.

## Scope

| # | Item | Layer |
|---|---|---|
| 1 | Partner active/inactive indicator unreadable | `admin/` |
| 2 | Toggling active feels unresponsive | `admin/` |
| 3 | Deactivating a partner does not sign out its brand session | `api/` + `app/` |
| 4 | Feedback dialog opens and immediately dismounts | `app/` |
| 5 | Focus skips the standard select while BRS standards load | `app/` |
| 6 | `species` on the cultivar entity, grouped select, admin filter | `api/` + `app/` + `admin/` |

Out of scope, explicitly: no CRUD for species (a fixed enum, per Samuel); no
retroactive Spring Boot work; no changes to the staff auth system.

---

## 1. Partner status indicator

**Current state.** `admin/src/features/partners/components/PartnersGrid.tsx:251`
renders a 6px dot plus 12px text, `pasture.500` for active and `warning.600`
for inactive, tucked into the top-right of the card beside a 3-line-clamped
name. Both states are the same shape at the same weight in the same slot, so
the only signal is hue — and `pasture.400/500` against `warning.600` is a
hue-only distinction at a size below where hue reads reliably.

**Design.** Two changes, one strengthening the badge, one strengthening the
card.

*Badge.* Replace the dot+text pair with a filled status chip: `borderRadius`
`full`, `px={2}` `py={0.5}`, `textStyle="label"`. Active uses
`secondaryContainer` / `onSecondaryContainer`; inactive uses the warning
container pair. A filled chip differs from an unfilled one in area, not just
hue, so it survives peripheral vision and the colour-vision-deficient case.

*Card.* An inactive partner's card drops to `opacity: 0.6` and loses its
`surface` background in favour of the page background, so the grid reads
"these ones are switched off" before you parse any single card. Logo,
name, and actions stay full-contrast — dimming a control you still need to
click is a usability regression, so the opacity applies to the info block
only, not the action row.

Same treatment is **not** applied to `admin/`'s users table pending/active
badge in this batch. It has the same weakness, but changing it is P5's sweep,
and doing it here would put an unrelated file in the diff.

## 2. Toggle responsiveness

**Root cause.** `PartnersGrid.tsx:117` `handleToggleActive` awaits `update()`,
then calls `refetch()`. Three things compound:

1. Nothing changes in the UI between pointerdown and the response landing.
   No spinner, no disabled state, no optimistic flip. On a cold API that is
   several hundred ms of a button that looks ignored.
2. `refetch()` is redundant. `PartnersProvider.update` (line 101–103) already
   patches the partner into state from the response body.
3. The write broadcasts a `partners` SSE event, which drives a third sync.

So one click costs one write, one redundant full list sync, and one
SSE-triggered full list sync — and shows feedback for none of them.

**Design.** Optimistic flip plus a per-row pending lock:

- Hold `togglingId: string | null` in `PartnersGrid`. Set it on click, clear
  it in `finally`.
- The power button renders `loading` while `togglingId === partner.id`, and
  every action button on that card is `disabled` — a second click during the
  in-flight write must not queue a second toggle.
- The status chip flips immediately on click, from a locally-derived
  optimistic value, and reverts in the `catch` alongside the existing error
  toast. The toast already exists; it becomes the revert's explanation
  rather than the only feedback.
- Delete the `refetch()` call. `update` patches state; SSE covers the
  multi-admin case.

Optimistic-flip-then-revert is correct here specifically because the write is
a single boolean with no server-side derivation — the server cannot return a
different value than the one requested except by failing outright.

## 3. Deactivation must end the brand session

**Current state.** `api/internal/partner_brands/auth/service.go:72` rejects
login with `myerrors.ErrPartnerInactive` (already mapped to 403 in
`my_errors/errors.go:130`). That is the **only** place the flag is read. An
already-issued brand JWT keeps working until it expires, and
`handleSessionRefresh` (`routes.go:218`) mints a new pair from the refresh
token without consulting the partner at all. Deactivation therefore does
nothing to a live session.

**Design.** Three layers, in the order they take effect.

*Layer 1 — reject on the next authenticated request.* A **new** middleware,
`auth.RequireActivePartner(q sqlc.Querier)`, resolves the brand's partner from
the claims and fails closed with `ErrPartnerInactive` (403) when it is
inactive. This is the correctness floor: it holds for a client that never
connected to SSE, and it is the only layer that cannot be bypassed.

It must be a separate middleware, not a change to `auth.RequireAuth`.
`RequireAuth` (`internal/auth/middleware.go:21`) is cookie-generic, has no DB
access, and is shared by both auth systems; giving it a querier to serve one
subject type is the wrong coupling. `RequireActivePartner` composes into the
two route wrappers a brand session can reach
(`internal/server/routes.go:103-105`):

- `brandOnly` — always applies.
- `protected` — applies **only** when `claims.SubjectType ==
  partnerauth.SubjectType`. `protected` also serves staff sessions, which
  have no partner and must pass through untouched.

`staffOnly` is unchanged.

**One route must be exempt: `POST /auth/brand/logout`.** It is `brandOnly`, so
a blanket application would 403 the deactivated brand's own sign-out and leave
its refresh token live in the DB. Register it with the plain `brandOnly`
wrapper and apply `RequireActivePartner` to the others. This is the only
exemption; getting it wrong is a security regression, not a UX one.

Supporting query: `GetPartnerBrandByID` does not currently select the
partner's active flag (`internal/db/queries/partner_brands.sql:18`). Add a
narrow `GetPartnerActiveByBrandID :one` returning a single bool rather than
widening the existing row — the middleware needs one column on every request
and should not drag the logo join with it.

This costs one indexed lookup per authenticated brand request. Acceptable —
the brand-reachable endpoint set is small and already DB-bound. Do **not**
add a cache in this batch; a stale cache reintroduces exactly the bug being
fixed.

*Layer 2 — refuse the refresh.* `handleSessionRefresh` on the brand branch
applies the same check before minting tokens, and revokes the refresh token
when it fails. Without this, a deactivated brand's client silently
re-authenticates itself on the next refresh tick.

*Layer 3 — SSE for instant sign-out.* `partners` is already in
`brandVisibleEntities` (`internal/sse/service.go:25`), so a brand session
already receives the `partners` update event today, and `app/`'s
`AuthProvider` **already reacts to it** — `AuthProvider.tsx:102-109` re-syncs
the partner via `syncPartnerToDB` on every `partners` event, and swallows the
failure in a `catch`.

So no new endpoint and no extra round-trip: once Layer 1 lands, that existing
`getPartnerByID` call is itself the re-validation. It returns 403
`partner_inactive` for a deactivated partner, and `syncPartnerToDB`'s catch
gains a branch that triggers forced sign-out instead of only logging. Any
other failure keeps today's log-and-continue behaviour — a network blip must
not sign anyone out.

Deriving the verdict from a real authenticated request rather than the event
payload is also the safe direction: the SSE payload deliberately carries no
partner/brand data (`sse/service.go:20`), and widening it to carry an "is this
you" hint would leak partner state to every connected brand.

**Machine-readable error.** `ErrPartnerInactive`'s message string is currently
matched by nothing on the frontend. The 403 body must carry a stable code
(`partner_inactive`) that `app/` switches on. Matching the English prose
string across the API boundary is the failure mode CLAUDE.md already warns
about for SSE entity literals; don't repeat it here.

Plumbing this needs two small changes, because today the code cannot reach the
frontend at all:

- `api/`: `helpers.Response` gains `Code string \`json:"code,omitempty"\``,
  and a `WriteErrorCode(w, status, err, code)` variant sets it. `WriteError`
  keeps its current signature and behaviour, so no existing call site changes.
- `app/`: `parseResponse` (`app/src/lib/api/helpers.ts`) currently throws a
  bare `Error` carrying only `body.error`, discarding the status and any code.
  It throws an `ApiError extends Error` with `status` and `code` instead.
  Because `ApiError` is an `Error`, every existing `catch` keeps working
  unchanged.

**Forced sign-out must not call the logout endpoint.** `handleLogout`
(`AuthProvider.tsx:121`) starts with `await logout()`. Under Layer 1 that
request 403s for a deactivated brand. Factor the local teardown (clear brand,
`deleteAllStandards`, `deleteAllBrsStandards`,
`clearCultivarStandardFromSession`, clear the comparisons key, navigate) into
a `clearSession()` helper. `handleLogout` calls `logout()` and then
`clearSession()` **in a `finally`**, so a failing revoke never strands the
user signed-in-looking; the forced path calls `clearSession()` alone. The
stale cookie left behind is harmless — every request it authenticates now
403s.

**Sign-out UX.** On forced sign-out, `app/` navigates to `/sign-in` and shows
a **persistent inline banner**, not a toast — a toast that fires during a
route change is the one message a user most needs and least likely sees.
Wording stays vague about account state:

> "Este acesso foi desativado. Entre em contato com seu parceiro."

All three locales get the key. The reason travels as router state
(`navigate("/sign-in", { state: { reason: "partner_inactive" } })`), not a
query param or storage key — it must not survive a reload or be forgeable
from a pasted URL. `SignIn` reads it from `useLocation().state` and renders
the banner above the code field.

**Known consequence, accepted.** A forced sign-out clears `app/`'s
brand-scoped IndexedDB stores (the `sessionBrandId` mismatch path in
`features/brs/api.ts`), discarding an in-progress calculation. Engineering
around that — draft persistence across sessions — is disproportionate to a
deactivation event that should be rare and deliberate.

## 4. Feedback dialog opens and dismounts

**Status: believed already fixed, must be reproduced before any code is
written.** Commit `c2760da` fixed exactly this symptom by deferring
`FeedbackDialog`'s open to the account surface's `onExitComplete`, so the
closing surface's outgoing focus no longer reads as an outside interaction
against the freshly-topmost dialog. That fix is on `development` and has
never been pushed, so a deployed build still exhibits the bug.

**Design.** Task 1 of the implementation plan is a reproduction attempt on
local `development` in Firefox, both the popover (≥md) and drawer (<md)
trigger paths. If it does not reproduce, the item closes as
already-fixed and the plan records the evidence. If it does reproduce, the
`systematic-debugging` process starts fresh from Phase 1 — the earlier root
cause is then known-incomplete, and must not be patched over.

`GeneratePDFDialog` → `PdfPreviewDialog` is the one other same-tick
open/close pair in either app (CLAUDE.md open debt). Check it in the same
browser session while the harness is up. It stays P5's to fix; this batch
only records whether it reproduces.

## 5. Focus skips the standard select

**Root cause, confirmed by reading the chain, not guessed.**

`FormSelect` (`app/src/components/common/FormSelect.tsx:45`) calls
`focusNextField(trigger, 100)` after a value is picked. `focusNextField`
(`app/src/utils/dom.ts:23`) resolves "next field" by querying the **live DOM
100ms later** and taking `focusable[currentIndex + 1]`.

`SPVCalculator.tsx:165` swaps the standard `FormSelect` for a `<Skeleton>`
while `standardsLoading` is true. A Skeleton is a `div`, absent from
`FOCUSABLE_SELECTOR`. So at settle time the standard field does not exist in
the DOM, index+1 resolves to the **method** select, and `focusNextField`
does not merely focus it — it calls `.click()` (dom.ts:33) because it is a
`role="combobox"` button, popping the wrong listbox open.

Why only the BRS path: choosing a BRS cultivar flips `is_brs`, which refetches
the BRS-resolved standard list, which is the only path that raises
`standardsLoading`. An own-brand cultivar's standards are already resident, no
skeleton renders, no bug.

**Design.** Keep the field mounted; never let the advance chain see a gap.

- `FormSelect` gains a `loading?: boolean` prop. When set, the trigger renders
  with a spinner in the indicator group, an empty collection, and
  `aria-busy`, but stays a real focusable, non-`disabled` button. (`disabled`
  is wrong: `FOCUSABLE_SELECTOR` excludes disabled buttons, so it would
  reproduce the skip.)
- `SPVCalculator` drops the Skeleton branch and passes
  `loading={standardsLoading}` to the standard `FormSelect`.
- Opening a loading select is suppressed inside `FormSelect`, so
  `focusNextField`'s `.click()` parks focus on the right control without
  popping an empty listbox.
- When `loading` goes false while the trigger holds focus, `FormSelect` opens
  it. That restores the uninterrupted keyboard-only fill the advance chain
  exists to provide, and is scoped to "we were the focused element", so it
  cannot steal focus from anywhere else.

A regression test asserts that with `standardsLoading` true, the standard
select's trigger is present in the DOM and is the element after the cultivar
trigger in `FOCUSABLE_SELECTOR` order. The `.click()`-the-wrong-select
symptom is a jsdom-visible bug — unlike P4's four, this one does not need a
browser to catch. Confirm in Firefox anyway; the 100ms timing is real.

## 6. `species` on the cultivar entity

### Terminology

The field is `species`, storing the **binomial** (`Urochloa brizantha`), not
the genus. Grouping in the UI is by genus; the stored value is the species
because *U. brizantha* and *U. decumbens* have different PMS and seeding rates,
and a seed calculator that cannot tell them apart is wrong.

**Stored name ≠ displayed name, deliberately.** *Brachiaria* was sunk into
*Urochloa* and *Panicum maximum* moved to *Megathyrsus maximus*, but Brazilian
agro — and the seed bag — still says *Brachiaria* and *Panicum*. Sator stores
the accepted binomial so the data does not rot, and displays the trade name so
it reads as the market speaks. Nobody outside the database ever sees
"Urochloa".

That means the **display genus is data, not a derivation**. An earlier draft
had the frontends compute the group header as `species.split(" ")[0]`, which
would have printed "Urochloa" and "Megathyrsus" as the `app/` dropdown's
group headers — the exact names the field exists to hide. Instead each species
record carries its display genus, the API owns it, and neither frontend
derives anything:

```
{ value: "Urochloa brizantha", genus: "Brachiaria", label: "Brachiaria brizantha" }
{ value: "Megathyrsus maximus", genus: "Panicum",    label: "Panicum maximum" }
{ value: "Cenchrus purpureus",  genus: "Cenchrus",   label: "Capim-elefante" }
```

For species with no renaming history, `genus` is just the first word — but it
is still stated, not computed, so there is one rule instead of a rule plus
exceptions.

`admin/` additionally shows the accepted binomial as secondary text on the
cultivar row, since staff benefit from knowing the real name. `app/` never
shows it — a farmer picking a cultivar does not need a taxonomy lesson.

### Storage and the enum

A hardcoded enum in the API, not a table. Samuel's ruling: the set is small
and stable, and a CRUD screen for it is scope nobody asked for.

- Postgres column `cultivars.species TEXT`, nullable, no DB-level enum type —
  a Postgres enum requires a migration to extend, and the API is where the
  validation belongs anyway.
- The API owns `var SpeciesList = []Species{...}` (value, genus, label) and
  rejects an unknown value with a new `myerrors.ErrInvalidSpecies` mapped
  to 400.
- `GET /cultivars/species` returns the list, so neither frontend hardcodes it.
  `admin/` fetches it — it needs the full set to populate the create/edit
  select and the filter, and staff are always online.
- **`app/` does not fetch it.** `CultivarResponse` carries the resolved
  `species_genus` and `species_label` alongside `species`, computed in the
  mapper from `SpeciesList` and never stored. `app/` therefore needs no second
  request, no IndexedDB store, and no `DB_VERSION` bump — the cultivar payload
  it already caches offline carries everything the grouped select renders.
- Nullable, and existing rows migrate to `NULL`. Cultivars without a species
  sort into an "Outras" group at the end of the select. Backfilling real
  values is data entry through the admin UI, not a migration — guessing a
  binomial for an existing row in SQL is how wrong taxonomy becomes
  permanent.

### The list

`Value` is stored and never displayed. `Genus` is the group header in `app/`
and the filter option in `admin/`. `Label` is what a user reads in a select.
Both display columns use the trade name, per the reconciliation above
([Kew POWO on *Megathyrsus maximus*](https://powo.science.kew.org/taxon/urn:lsid:ipni.org:names:60426565-2),
[Embrapa, Identificação de Forrageiras](https://www.embrapa.br/en/agropecuaria-oeste/transferencia-de-tecnologia/identificacao-de-forrageiras)).

Gramíneas:

| Value (stored) | Genus (displayed) | Label (displayed) |
|---|---|---|
| `Urochloa brizantha` | Brachiaria | Brachiaria brizantha |
| `Urochloa decumbens` | Brachiaria | Brachiaria decumbens |
| `Urochloa humidicola` | Brachiaria | Brachiaria humidicola |
| `Urochloa ruziziensis` | Brachiaria | Brachiaria ruziziensis |
| `Urochloa hybrida` | Brachiaria | Brachiaria híbrida |
| `Megathyrsus maximus` | Panicum | Panicum maximum |
| `Andropogon gayanus` | Andropogon | Andropogon gayanus |
| `Cenchrus ciliaris` | Cenchrus | Capim-buffel |
| `Cenchrus purpureus` | Cenchrus | Capim-elefante |
| `Paspalum atratum` | Paspalum | Paspalum atratum |
| `Setaria sphacelata` | Setaria | Setaria sphacelata |
| `Chloris gayana` | Chloris | Capim-rhodes |

Leguminosas:

| Value (stored) | Genus (displayed) | Label (displayed) |
|---|---|---|
| `Stylosanthes guianensis` | Stylosanthes | Estilosantes |
| `Arachis pintoi` | Arachis | Amendoim forrageiro |
| `Cajanus cajan` | Cajanus | Guandu |
| `Macroptilium atropurpureum` | Macroptilium | Siratro |
| `Pueraria phaseoloides` | Pueraria | Kudzu tropical |
| `Calopogonium mucunoides` | Calopogonium | Calopogônio |
| `Neonotonia wightii` | Neonotonia | Soja perene |

Deliberate exclusions: *Cynodon* (Tifton 85, Coastcross are vegetatively
propagated — no seed, so no SPV), and the annual/winter/cover block (*Avena*,
*Lolium*, *Sorghum*, *Crotalaria*, *Dolichos*) which is outside Sator's
pasture scope.

Every `Value` is a clean two-word binomial. Nothing depends on that anymore
now that `Genus` is stated rather than derived, but keep it — an entry that is
a seed mix rather than one species (e.g. "Estilosantes Campo Grande", which is
*S. capitata* + *S. macrocephala*) has no single correct PMS and is
deliberately excluded; Samuel confirmed 2026-08-08 that it isn't used.

Only two rows in this table have a `Genus` that is not the first word of
`Value` — `Urochloa*` → Brachiaria and `Megathyrsus maximus` → Panicum. Those
two are the entire reason the column exists.

### `app/` — grouped cultivar select

`CultivarsProvider`'s `cultivarOptions` memo
(`app/src/features/cultivars/context/CultivarsProvider.tsx:35`) becomes a
grouped structure: groups keyed by the cultivar's `species_genus` as returned
by the API, sorted alphabetically, cultivars sorted alphabetically within
each, and an "Outras" group last for `species_genus === null`. No string
splitting anywhere in `app/`.

`FormSelect` gains grouped-options support via Chakra's `Select.ItemGroup` +
`Select.ItemGroupLabel`. Existing flat callers keep working — the prop is
additive, and a flat `options` array renders exactly as it does today. This
matters: `FormSelect` has four call sites in `app/` (three in
`SPVCalculator`, one in `FeedbackDialog`), and only the cultivar one groups.

`focusNextField`'s DOM query is unaffected — group labels are not focusable.

### `admin/` — species on the cultivar, and a filter

- `CultivarDialog` gains a species select, fed by `GET /cultivars/species`.
  Optional, mirroring the nullable column.
- `CultivarsTable` gains a species filter beside the existing search. It
  filters by **genus**, not binomial — a filter with 19 near-identical Latin
  entries is unusable, and genus is what an admin actually thinks in. The
  option list is the species list deduplicated on its `genus` field, so the
  options read "Brachiaria" and "Panicum".
- The filter composes with search (AND), and resets pagination to page 1 on
  change, matching the existing search behaviour at
  `CultivarsTable.tsx:129`.
- The row shows the species as secondary text under the cultivar name.

### API surface

- `CultivarModel` gains `Species *string`.
- Create and update DTOs accept `species`, validated against the enum.
- `sqlc generate` after the migration and query edits; never hand-edit
  `internal/db/sqlc/`.
- The `cultivars` SSE broadcast is unchanged — the entity string is the same,
  and both frontends already re-sync cultivars on it.
- Version bump: this is additive and nullable, so **no API major bump**. Per
  `project_versioning_policy`, a minor bump lands with the change.

---

## Testing

Per component, mirroring CI (`.claude/skills/run-sator`):

- `api/`: `go test ./...`, plus new unit tests for the enum validator, the
  brand-auth inactive rejection (middleware and refresh paths), and the
  species column round-trip through the mapper.
- `admin/`: the optimistic toggle (flip, revert-on-error, double-click lock)
  and the species filter's genus derivation and AND-composition with search.
- `app/`: the loading-select focus chain regression, the grouped-options
  render, and the forced-sign-out branch on a 403 `partner_inactive`.

Browser pass in Firefox (no Chrome on this machine — `playwright-firefox`
skill), full stack via `./run up`, torn down with `./run down` in the same
turn:

1. Deactivate a partner in `admin/` with that partner's brand signed into
   `app/` in a second context. The `app/` session must sign out and land on
   `/sign-in` showing the banner, without a manual reload.
2. The feedback-dialog reproduction attempt (item 4), both trigger paths.
3. The BRS standard-select focus advance (item 5) at 390px.
4. The partner status chip in both colour modes at 390px and 1440px.

jsdom green is not evidence for items 3 and 4 — that is this area's standing
expectation, per CLAUDE.md.

## Global constraints

- `app/` and `admin/` share no package. Anything needed by both is written
  twice, independently. Never import across the app boundary.
- Sator has never deployed to production: delete and rename freely, no
  backward-compat shims, no redirects.
- Domain language is Portuguese in product copy; identifiers, DB columns, and
  routes are English. All three locales (`pt`, `en`, `es`) get every new key.
- Comments explain *why*, never *what*, and only where non-obvious.
- Never commit to `main`, never push, never `--force`.
- Anything behind `lazy()` must be imported by path and must not be
  re-exported from its feature barrel.
