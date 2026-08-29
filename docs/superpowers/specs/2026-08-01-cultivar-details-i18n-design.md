# Cultivar details auto-translation (growth_form, usage)

Date: 2026-08-01 · re-verified against the tree 2026-08-15 (see "Review notes")

## Background

`admin/` lets staff free-type two text fields on cultivar details:
`growth_form` and `usage` (`admin/src/features/cultivars/components/
CultivarDetailsDrawer/DetailsForm.tsx`). Everything else on that form is
numeric/enum. Staff write in Portuguese, per this repo's domain-language
convention (CLAUDE.md: "Domain language Portuguese in product docs").

Both apps already have a working three-locale system (`pt`/`en`/`es`) for
UI chrome — `LanguageContext`/`LanguageProvider`/`translations/{pt,en,es}.ts`
in each of `app/` and `admin/` independently. But `growth_form`/`usage` are
plain single-language `TEXT` columns on the backend
(`api/internal/cultivar`, migration `00002_add_cultivar_details.sql`), and
`CultivarDetails.tsx` in `app/` renders them verbatim regardless of the
viewer's selected language — a Spanish-only user opening cultivar details
sees Portuguese text for these two fields no matter what.

No translation-service integration exists anywhere in the repo today.

## Goals

- Staff type in whichever language they're comfortable with (typically
  Portuguese, but not assumed) — no new UI burden on `admin/`.
- The customer `app/` renders `growth_form`/`usage` in the viewer's selected
  locale (pt/en/es), matching how every other piece of app UI text already
  behaves.
- Existing cultivars' current Portuguese text is translated too, not just
  new/edited saves going forward.

## Non-goals

- No manual per-locale override UI for staff (auto-translation only; if
  translation quality becomes a problem later, that's a separate follow-up).
- No changes to any other cultivar field (all numeric/range/enum, no i18n
  need).

## Design

### Translation provider

DeepL API (Free tier — 500k characters/month, no billing account required).
New small backend package, `api/internal/translation`: a thin client with
one method, `Translate(ctx, text, targetLang) (string, error)`, wrapping a
single DeepL REST call. `DEEPL_API_KEY` added to `.env`/`example.env`.

One DeepL-specific detail worth pinning down now rather than leaving to
guesswork in the plan: DeepL requires `PT-BR` (not bare `PT`, which it
treats as European Portuguese) as the *target* code to get Brazilian
Portuguese output — relevant whenever the detected source is `en` or `es`
and the `pt` column needs filling. Source-language *detection* returns the
generic `PT` either way, which maps fine to this app's single `pt` locale.

### Schema

`growth_form`/`usage` each become 3 columns instead of 1:
`growth_form_pt`, `growth_form_en`, `growth_form_es` (same for `usage`).
Migration renames the existing columns to `_pt` and adds `_en`/`_es` as
nullable `TEXT`.

Plus one small tracking column per field, `growth_form_source_lang` /
`usage_source_lang` (`TEXT`, one of `pt`/`en`/`es`) — needed so the admin
edit form knows which of the 3 columns holds the staff member's own words
versus a translation, for round-trip editing (see Read path). Existing
rows backfill this to `pt`, matching the assumed-Portuguese convention
they were written under before this feature existed.

Rationale for fixed columns over a JSON map: the locale set is small and
fixed (matches the 3 locales already hardcoded in both apps'
`dictionaries`/`translations` objects) — plain columns stay consistent with
this codebase's sqlc-generated, explicitly-typed style, and need no new
serialization/validation layer.

### Write path

`api/internal/cultivar` service, on create/update of cultivar details: when
`growth_form` or `usage` is provided (non-nil), detect which of the 3
locales the staff member actually typed in — DeepL's translate call
returns `detected_source_language` for free on every request, so no
separate detection call is needed. Policy:

- Detected language is `pt`, `en`, or `es`: store the raw input verbatim in
  that column, call DeepL to translate into the other two target
  languages, and set `_source_lang` to the detected locale.
- Detected language is something else (staff typed in an unsupported/
  unexpected language): store the raw input verbatim in `_pt` as the
  pragmatic default (this project's domain-language convention), set
  `_source_lang` to `pt`, and still request DeepL translations into
  `en`/`es` from the raw input — DeepL translates from any of its ~30
  supported source languages regardless of whether it matches one of this
  app's 3 locale columns, so `en`/`es` still end up correct even though the
  "original" landed in the `pt` slot by convention rather than by
  detection.

Each of the two fields (`growth_form`, `usage`) is detected/translated
independently — a staff member could type one in Portuguese and the other
in Spanish and both resolve correctly on their own. Re-editing later
re-detects from scratch each save (if a field's language changes between
edits, `_source_lang` and all 3 columns are simply recomputed from the new
input — no versioning/history needed).

If a translation call fails outright (including an entirely unsupported
source language DeepL can't process at all), the whole save fails
(surfaced as a normal 5xx to the admin UI) — silently storing untranslated
text under the wrong locale's column would reintroduce the exact bug this
feature fixes, just one layer deeper and harder to notice.

Clearing a field (empty/null) clears all three columns; no translation call
needed for an empty string. **Note the existing update query's shape:**
`UpdateCultivarDetails` uses `COALESCE($n, column)` on every field, so passing
SQL `NULL` means "leave unchanged", not "clear". Clearing therefore has to write
empty strings into the three columns, not nulls — and `admin/`'s
`DetailsForm.tsx` currently sends `null` when the input is emptied
(`e.target.value || null`), which today silently cannot clear the field at all.
That is a pre-existing defect this change has to resolve one way or the other,
not something to inherit quietly.

### Backfill

One-off migration data step (or a small `cmd/` one-shot script, whichever
matches this repo's existing pattern for one-time data fixes — to confirm
during planning) that reads every cultivar with a non-null `growth_form_pt`
/`usage_pt` and no `_en`/`_es` yet, translates via the same DeepL client,
and fills them in. Runs once at deploy time for this change.

### Read path

`api/internal/cultivar` DTOs expose all three variants per field, with the
source language nested in the same object rather than as a sibling column:
`growth_form: { pt, en, es, source_lang }`, same for `usage`. The plan fixes
this shape; nothing else in the repo consumes these fields.

`app/src/features/cultivars/components/CultivarDetails.tsx` (the `DetailRow`
calls around line 235) picks `details.growth_form[locale]` using the existing
`useLanguage()` locale, the same way every other piece of app copy already
resolves via `t()`. No per-request locale negotiation on the API side — the API
always returns all three, the client picks.

**`app/` caches `cultivar_details` in IndexedDB** (`src/lib/db`, store
`cultivar_details`), so records written before this change hold a plain `string`
where the new code expects an object. Per `CLAUDE.md`, cached records have to be
handled in their old shape, not merely as absent — the read helper must accept a
bare string as the `pt` value. This does **not** need a `DB_VERSION` bump; that
is for new object stores.

`admin/` has two consumers, not one: `DetailsView.tsx` (read-only, renders
`details.growth_form` directly) and the edit path. The edit path's round-trip
happens where the response is mapped into the request form — currently
`admin/src/features/cultivars/types/cultivars.ts` (`d.growth_form ?? null`), not
in `DetailsForm.tsx`, which only receives an already-built `CultivarDetailsRequest`.
That mapper must select `value[value.source_lang]` — whichever column holds the
staff member's own words, not necessarily `_pt` — so editing round-trips through
what they actually typed. On save the field is re-detected and re-translated from
scratch as described above.

## Error handling / edge cases

- DeepL request failure on save → save fails, admin sees an error, can
  retry (matches "Handle errors explicitly, no silent catches" from
  CLAUDE.md's global conventions).
- DeepL request failure during backfill for a given row → that row is
  skipped/logged, not fatal to the whole backfill run; re-run picks up any
  rows still missing `_en`/`_es`.
- A cultivar with `growth_form_pt` null: `_en`/`_es` stay null too, no
  translation call attempted (matches today's already-optional field).
- A row whose source text exists but a target-locale column is still null
  (a backfill row that hasn't been retried since an earlier translation
  failure, mid-migration, etc.): the app falls back to the source-language
  column (`_source_lang`) rather than rendering nothing — a stale-language
  value beats a value silently disappearing for a viewer in that locale.

## Testing

**There is no querier or pgx-transaction fake in `api/`.** `internal/cultivar`'s
own `service_test.go` says so in a comment, and `internal/image` has no such
harness either — the "mirrors how image upload is tested" premise in the original
draft was wrong. `CultivarService.CreateCultivarDetails` opens a transaction and
builds its querier with `sqlc.New(tx)` inside the method, so no injected fake can
observe the write at all. That constrains the test plan:

- Backend, pure unit: `translation.Localize`'s policy against a fake
  `Translator` (success, failure, empty input, unsupported source language).
- Backend, pure unit: extract the "localize both fields into the model" step out
  of the service into a plain function and test *that* — success,
  failure-aborts-before-any-DB-work, empty-string-skips-the-call. Asserting "no
  row was written" is only reachable through the `integration`-tagged
  `internal/testutil` harness against a real Postgres; keep it there or drop it,
  do not pretend a unit test covers it.
- Backend: unit test for the backfill logic against a small fixture set.
- Frontend (`app/`): extend `CultivarDetails.test.tsx` to assert the
  locale-matched value renders for each of the 3 locales, plus one case for a
  legacy cached record whose value is still a bare string.
  `CultivarList.test.tsx` also builds `growth_form`/`usage` fixtures and will
  need the same shape change.

## Review notes (2026-08-15)

Checked against the tree at `d7a4434`. What held: the two columns, migration
`00002`, the three-locale system in both apps, `admin/`'s free-typed inputs, and
the absence of any translation integration. What did not, and is corrected above:
the DTO shape was left unfixed and the plan had already fixed it; `admin/`'s
round-trip lives in the response→request mapper, not in `DetailsForm.tsx`;
`DetailsView.tsx` was missed entirely; `app/`'s IndexedDB cache holds the old
shape; the `COALESCE` update idiom cannot clear a field; and the testing section
assumed fakes this codebase does not have.

Amended after checking the deploy path: the backfill cannot be a standalone
`cmd/` binary. `api/Dockerfile` builds and copies exactly one binary, so a second
one would not exist in the Railway image, where the backfill is meant to run as a
Pre-deploy Command beside `./main migrate`. It becomes a `backfill-translations`
subcommand of the existing binary, and must exit 0 on per-row failures — a
non-zero exit from a Pre-deploy Command aborts the deployment.
