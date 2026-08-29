# Cultivar Details Auto-Translation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Store `cultivar_details.growth_form` and `.usage` in all three of the app's locales, auto-translated from whichever language the staff member typed, so a Spanish- or English-speaking customer never sees raw Portuguese in cultivar details.

**Architecture:** Each of the two free-text columns becomes four: `_pt`, `_en`, `_es`, and `_source_lang`. On save, the backend sends the text to DeepL, which reports the detected source language on the same call it returns a translation for — the raw text lands in its detected locale's column, DeepL fills the other two, and `_source_lang` records which one is the original so the admin form can round-trip it. A one-off backfill translates the rows that already exist. The API returns all three variants and the client picks by locale, so there is no per-request locale negotiation.

**Tech Stack:** Go 1.x + pgx/v5 + sqlc + goose migrations; DeepL API Free over HTTPS (no SDK — a hand-rolled client mirroring `internal/helpers/resend.go`); React 19 + TypeScript in `app/` and `admin/`; vitest.

**Spec:** `docs/superpowers/specs/2026-08-01-cultivar-details-i18n-design.md`

## Global Constraints

- Never hand-edit `api/internal/db/sqlc/` — run `sqlc generate` from `api/` after touching `internal/db/queries/` or `internal/db/migrations/`.
- Every write follows: pgx transaction → `sqlc.New(tx)` querier → write → `CreateEvent` in the same tx → commit → `s.e.Broadcast(event)` only after commit succeeds. The existing `cultivar_details` SSE entity literal is `cultivar_details` — reuse it, do not invent a new one.
- All domain errors go in `internal/my_errors` and must be added to the `HTTPStatus` switch.
- The DeepL call happens **before** the transaction opens. Never hold a pgx transaction open across an external HTTP request.
- DeepL target codes: use `PT-BR` (not bare `PT`, which DeepL treats as European Portuguese), `EN-US`, and `ES`. Detection returns the generic `PT`/`EN`/`ES`, which maps to this app's `pt`/`en`/`es` locales.
- `DEEPL_API_KEY` goes in `config/config.go` and `api/example.env` — **never** in `.env` directly, and never committed with a real value.
- Frontend feature modules are imported through their barrel `index.ts` only.
- This changes the shape of an existing API response (`growth_form` goes from `string` to a per-locale object), which is **breaking**: run `./bump-version.sh major` once the change lands, per the repo's versioning policy.
- Verification (mirrors CI): `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`; `cd app` (or `admin`) `&& npm test && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json && npm run lint && npm run check:tokens`. **Do not use `npx tsc --noEmit`** — it resolves the solution-style `tsconfig.json` (`"files": []`) and reports success having checked nothing.
- `git add` takes exact file paths, never a directory pathspec — multiple agents share this working tree and a broad add sweeps a sibling's staged work into your commit. The commit commands below are written that way; keep them that way.
- **There is no querier or pgx-transaction fake in `api/`.** `CultivarService` builds its querier with `sqlc.New(tx)` inside each method, so nothing injected can observe a write. Unit tests target extracted pure functions; anything needing a real write goes in the `integration`-tagged `internal/testutil` harness.
- Never commit unless the plan step says to, and never push.

---

## File Structure

- Create: `api/internal/translation/client.go` — the DeepL HTTP client.
- Create: `api/internal/translation/client_test.go`
- Create: `api/internal/translation/translate.go` — the detect-and-fill-all-locales policy, independent of HTTP.
- Create: `api/internal/translation/translate_test.go`
- Create: `api/internal/db/migrations/00021_add_cultivar_details_i18n.sql`
- Modify: `api/config/config.go`, `api/example.env`
- Modify: `api/internal/db/queries/cultivar_details.sql`
- Modify: `api/internal/cultivar/{model.go,dto.go,mapper.go,service.go}`
- Modify: `api/internal/server/routes.go` (inject the translator into `NewCultivarService`)
- Modify: `api/cmd/api/main.go` — a `backfill-translations` subcommand (not a new `cmd/` binary; see Task 4)
- Modify: `app/src/features/cultivars/types/cultivarDetails.ts`, `app/src/features/cultivars/components/CultivarDetails.tsx`, and its two test files (`CultivarDetails.test.tsx`, `CultivarList.test.tsx` — both build `growth_form`/`usage` fixtures)
- Modify: `admin/src/features/cultivars/types/cultivars.ts` (the response→request mapper is the round-trip point), `admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsView.tsx`

Task order puts the pure-logic package first (no DB, no HTTP, fastest feedback), then schema, then the wiring that depends on both.

---

### Task 1: Translation package — client and policy

**Files:**
- Create: `api/internal/translation/client.go`, `api/internal/translation/client_test.go`
- Create: `api/internal/translation/translate.go`, `api/internal/translation/translate_test.go`
- Modify: `api/config/config.go:57` (struct, next to `ResendAPIKey`) and `:181` (the `LoadConfig` literal), `api/example.env:51` (next to `RESEND_API_KEY`)

**Interfaces:**
- Produces:
  - `type Lang string` with constants `LangPT Lang = "pt"`, `LangEN Lang = "en"`, `LangES Lang = "es"`
  - `type Localized struct { PT, EN, ES string; SourceLang Lang }`
  - `type Translator interface { Translate(ctx context.Context, text string, target Lang) (translated string, detectedSource Lang, err error) }`
  - `type DeepLClient struct { ... }` with `func NewDeepLClient(apiKey string, timeout time.Duration) *DeepLClient` satisfying `Translator`
  - `func Localize(ctx context.Context, t Translator, text string) (Localized, error)`

- [ ] **Step 1: Write the failing policy test**

Create `api/internal/translation/translate_test.go`. Use a fake `Translator` so this test never touches the network:

```go
package translation

import (
	"context"
	"errors"
	"testing"
)

type fakeTranslator struct {
	detected Lang
	out      map[Lang]string
	err      error
	calls    []Lang
}

func (f *fakeTranslator) Translate(ctx context.Context, text string, target Lang) (string, Lang, error) {
	f.calls = append(f.calls, target)
	if f.err != nil {
		return "", "", f.err
	}
	return f.out[target], f.detected, nil
}

func TestLocalizeKeepsPortugueseSourceVerbatim(t *testing.T) {
	f := &fakeTranslator{detected: LangPT, out: map[Lang]string{LangEN: "Bunch grass", LangES: "Pasto en macolla"}}

	got, err := Localize(context.Background(), f, "Touceira")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.PT != "Touceira" {
		t.Errorf("PT = %q, want the input verbatim", got.PT)
	}
	if got.EN != "Bunch grass" || got.ES != "Pasto en macolla" {
		t.Errorf("EN/ES = %q/%q, want the translated values", got.EN, got.ES)
	}
	if got.SourceLang != LangPT {
		t.Errorf("SourceLang = %q, want pt", got.SourceLang)
	}
}

func TestLocalizeKeepsSpanishSourceVerbatim(t *testing.T) {
	f := &fakeTranslator{detected: LangES, out: map[Lang]string{LangPT: "Touceira", LangEN: "Bunch grass"}}

	got, err := Localize(context.Background(), f, "Pasto en macolla")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.ES != "Pasto en macolla" {
		t.Errorf("ES = %q, want the input verbatim", got.ES)
	}
	if got.SourceLang != LangES {
		t.Errorf("SourceLang = %q, want es", got.SourceLang)
	}
}

func TestLocalizeStoresUnsupportedSourceUnderPT(t *testing.T) {
	// DeepL detected a language this app has no column for (e.g. French).
	f := &fakeTranslator{detected: Lang("fr"), out: map[Lang]string{LangPT: "Touceira", LangEN: "Bunch grass", LangES: "Pasto en macolla"}}

	got, err := Localize(context.Background(), f, "Touffe")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if got.PT != "Touffe" {
		t.Errorf("PT = %q, want the raw input parked in the pt slot", got.PT)
	}
	if got.EN != "Bunch grass" || got.ES != "Pasto en macolla" {
		t.Errorf("EN/ES = %q/%q, want real translations even for an unsupported source", got.EN, got.ES)
	}
	if got.SourceLang != LangPT {
		t.Errorf("SourceLang = %q, want pt by convention", got.SourceLang)
	}
}

func TestLocalizeFailsWhenTranslationFails(t *testing.T) {
	f := &fakeTranslator{err: errors.New("deepl down")}

	if _, err := Localize(context.Background(), f, "Touceira"); err == nil {
		t.Fatal("Localize succeeded, want an error — a failed translation must abort the save")
	}
}

func TestLocalizeSkipsCallsForEmptyText(t *testing.T) {
	f := &fakeTranslator{}

	got, err := Localize(context.Background(), f, "")
	if err != nil {
		t.Fatalf("Localize: %v", err)
	}
	if len(f.calls) != 0 {
		t.Errorf("made %d translate calls for empty text, want 0", len(f.calls))
	}
	if got.PT != "" || got.EN != "" || got.ES != "" {
		t.Errorf("got %+v, want all-empty", got)
	}
}
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && go test ./internal/translation/...`
Expected: FAIL — the package does not exist.

- [ ] **Step 3: Write the policy**

Create `api/internal/translation/translate.go`:

```go
package translation

import (
	"context"
	"fmt"
)

type Lang string

const (
	LangPT Lang = "pt"
	LangEN Lang = "en"
	LangES Lang = "es"
)

// Localized holds one piece of staff-entered text in every locale the apps
// render, plus which one the staff member actually typed — the admin edit
// form reloads that one so editing round-trips through the original words
// rather than a translation of them.
type Localized struct {
	PT         string
	EN         string
	ES         string
	SourceLang Lang
}

type Translator interface {
	Translate(ctx context.Context, text string, target Lang) (string, Lang, error)
}

func (l *Localized) set(lang Lang, text string) {
	switch lang {
	case LangEN:
		l.EN = text
	case LangES:
		l.ES = text
	default:
		l.PT = text
	}
}

// Localize fills every locale for one field. The first call doubles as
// language detection — DeepL reports the source language on the same
// response as the translation, so no separate detection request is needed.
// A source language this app has no column for is parked in PT by
// convention (the project's domain language); its EN/ES translations are
// still correct, since DeepL translates from any of its supported sources.
func Localize(ctx context.Context, t Translator, text string) (Localized, error) {
	if text == "" {
		return Localized{SourceLang: LangPT}, nil
	}

	first, detected, err := t.Translate(ctx, text, LangEN)
	if err != nil {
		return Localized{}, fmt.Errorf("translating to en: %w", err)
	}

	source := detected
	if source != LangPT && source != LangEN && source != LangES {
		source = LangPT
	}

	out := Localized{SourceLang: source}
	out.set(source, text)
	if source != LangEN {
		out.EN = first
	}

	for _, target := range []Lang{LangPT, LangES} {
		if target == source {
			continue
		}
		translated, _, err := t.Translate(ctx, text, target)
		if err != nil {
			return Localized{}, fmt.Errorf("translating to %s: %w", target, err)
		}
		out.set(target, translated)
	}

	return out, nil
}
```

Note the `LangEN` case: when the detected source *is* English, `out.set(source, text)` already stored the raw input in `EN`, and the first call's result is discarded — that is intentional, DeepL round-tripping EN→EN would otherwise overwrite the staff member's own words.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd api && go test ./internal/translation/...`
Expected: PASS, all five cases.

- [ ] **Step 5: Write the failing HTTP client test**

Create `api/internal/translation/client_test.go` using `httptest.NewServer` and the client's overridable `baseURL`, exactly as `internal/helpers/resend.go`'s tests do (read them first). Cases:
1. Sends `auth_key`/`Authorization` and the target code, and parses `translations[0].text` + `translations[0].detected_source_language`.
2. Maps DeepL's `PT` detection to `LangPT`, `EN-US`/`EN-GB`/`EN` to `LangEN`, `ES` to `LangES`.
3. Returns an error on a non-2xx response, including the status code in the message.

- [ ] **Step 6: Run it to verify it fails**

Run: `cd api && go test ./internal/translation/...`
Expected: FAIL — `NewDeepLClient` is undefined.

- [ ] **Step 7: Write the client**

Create `api/internal/translation/client.go`, mirroring `internal/helpers/resend.go`'s structure (struct with `apiKey`, `httpClient`, test-overridable `baseURL`; `http.NewRequestWithContext`; status check with the body in the error).

DeepL's free endpoint is `https://api-free.deepl.com/v2/translate`; auth is the header `Authorization: DeepL-Auth-Key <key>`. The request is form-encoded with `text` and `target_lang`; the response is `{"translations":[{"detected_source_language":"PT","text":"..."}]}`.

Map this app's `Lang` to DeepL target codes in one place:

```go
// DeepL treats a bare "PT" target as European Portuguese; this project is
// Brazilian Portuguese throughout, so the target must be PT-BR. Detection
// returns the generic codes, which is why the reverse map is separate.
func deepLTarget(l Lang) string {
	switch l {
	case LangEN:
		return "EN-US"
	case LangES:
		return "ES"
	default:
		return "PT-BR"
	}
}
```

- [ ] **Step 8: Add the config entry**

In `api/config/config.go`, add to the struct near `ResendAPIKey`:

```go
	// DeepL translates staff-entered cultivar text into the app's other
	// locales at save time. Free tier: 500k characters/month.
	DeepLAPIKey string
```

and to the loader near line 181:

```go
		DeepLAPIKey: os.Getenv("DEEPL_API_KEY"),
```

In `api/example.env`, next to `RESEND_API_KEY`:

```
# DeepL (cultivar detail auto-translation). Free tier key from
# https://www.deepl.com/pro-api — 500k characters/month.
DEEPL_API_KEY="your_deepl_api_key"
```

- [ ] **Step 9: Run the full API verification**

Run: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`
Expected: `gofmt -l .` prints nothing; everything else passes.

- [ ] **Step 10: Commit**

```bash
git add api/internal/translation/client.go api/internal/translation/client_test.go \
        api/internal/translation/translate.go api/internal/translation/translate_test.go \
        api/config/config.go api/example.env
git commit -m "feat(api): add a DeepL translation client and locale-fill policy"
```

---

### Task 2: Schema and queries

**Files:**
- Create: `api/internal/db/migrations/00021_add_cultivar_details_i18n.sql`
- Modify: `api/internal/db/queries/cultivar_details.sql`

**Interfaces:**
- Produces: columns `growth_form_pt/_en/_es/_source_lang` and `usage_pt/_en/_es/_source_lang` on `cultivar_details`; regenerated sqlc params/rows carrying them.

- [ ] **Step 1: Confirm the next migration number**

Run: `ls api/internal/db/migrations/ | tail -3`
Expected: the highest existing is `00020_add_cultivar_species.sql` (added after this plan was written), so this migration is `00021`. If something higher exists, use the next integer instead.

- [ ] **Step 2: Write the migration**

Create `api/internal/db/migrations/00021_add_cultivar_details_i18n.sql`:

```sql
-- +goose Up
-- +goose StatementBegin
ALTER TABLE cultivar_details
    RENAME COLUMN growth_form TO growth_form_pt;

ALTER TABLE cultivar_details
    RENAME COLUMN usage TO usage_pt;

ALTER TABLE cultivar_details
    ADD COLUMN growth_form_en text,
    ADD COLUMN growth_form_es text,
    ADD COLUMN growth_form_source_lang text NOT NULL DEFAULT 'pt',
    ADD COLUMN usage_en text,
    ADD COLUMN usage_es text,
    ADD COLUMN usage_source_lang text NOT NULL DEFAULT 'pt',
    ADD CONSTRAINT growth_form_source_lang_valid
        CHECK (growth_form_source_lang IN ('pt', 'en', 'es')),
    ADD CONSTRAINT usage_source_lang_valid
        CHECK (usage_source_lang IN ('pt', 'en', 'es'));
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
ALTER TABLE cultivar_details
    DROP CONSTRAINT growth_form_source_lang_valid,
    DROP CONSTRAINT usage_source_lang_valid,
    DROP COLUMN growth_form_en,
    DROP COLUMN growth_form_es,
    DROP COLUMN growth_form_source_lang,
    DROP COLUMN usage_en,
    DROP COLUMN usage_es,
    DROP COLUMN usage_source_lang;

ALTER TABLE cultivar_details
    RENAME COLUMN growth_form_pt TO growth_form;

ALTER TABLE cultivar_details
    RENAME COLUMN usage_pt TO usage;
-- +goose StatementEnd
```

Existing rows keep their Portuguese text in `_pt` (the rename preserves it) and default to `'pt'` as the source language — matching the assumed-Portuguese convention they were written under.

- [ ] **Step 3: Update the queries**

In `api/internal/db/queries/cultivar_details.sql`, replace `growth_form` and `usage` in `CreateCultivarDetails`' column list (currently `$1`–`$17`) and `UpdateCultivarDetails`' `SET` clause with the eight new columns, keeping the existing `COALESCE($n, column)` idiom for every one of them in the update. Renumber the positional parameters carefully — they are sequential and every later parameter shifts by six.

**The `COALESCE` idiom cannot clear a field.** Passing SQL `NULL` means "leave unchanged", so the service must write empty strings, not nulls, when the staff member empties the input — and `admin/`'s `DetailsForm.tsx` currently sends `null` in exactly that case (`e.target.value || null`), which means clearing has never worked. Decide it explicitly here: either the mapper converts an empty/absent request field to `""` for these six text columns, or the query stops using `COALESCE` for them. Do not leave it implicit.

`ListCultivarDetails` and `GetCultivarDetailsByCultivarID` are `SELECT *` and need no edit.

- [ ] **Step 4: Regenerate sqlc**

Run: `cd api && sqlc generate`
Expected: no errors; `internal/db/sqlc/` now carries the new fields. Do not hand-edit anything under that directory.

- [ ] **Step 5: Verify the migration applies**

Consult the `run-sator` skill, then in a single shell invocation: `./run up -d`, `./run migrate`, confirm it reports success, and `./run down` in the same invocation.

- [ ] **Step 6: Commit**

```bash
git add api/internal/db/migrations/00021_add_cultivar_details_i18n.sql \
        api/internal/db/queries/cultivar_details.sql api/internal/db/sqlc/
git commit -m "feat(api): store cultivar detail text per locale"
```

---

### Task 3: Service, model, and DTO wiring

**Files:**
- Modify: `api/internal/cultivar/model.go:28,30`, `api/internal/cultivar/dto.go:43,45` (request) and `:62,64` (response), `api/internal/cultivar/mapper.go`
- Modify: `api/internal/cultivar/service.go:22` (constructor), `:298` (`CreateCultivarDetails`), `:341` (`UpdateCultivarDetails`)
- Modify: `api/internal/server/routes.go:55`
- Test: `api/internal/cultivar/service_test.go`

**Interfaces:**
- Consumes: `translation.Translator`, `translation.Localize`, `translation.Localized` from Task 1; the regenerated sqlc params from Task 2.
- Produces:
  - `func NewCultivarService(db helpers.PGXTransactor, q sqlc.Querier, e *sse.EventService, tr translation.Translator) *CultivarService` (signature change — update the call in `routes.go`)
  - JSON: `"growth_form": {"pt": "...", "en": "...", "es": "...", "source_lang": "pt"}`, same shape for `"usage"`.

- [ ] **Step 1: Write the failing service test**

**This codebase has no querier fake and no pgx-transaction fake** — `internal/cultivar/service_test.go` says so in its own comment, and `internal/image` (the original draft's cited precedent) has no such harness either. `CreateCultivarDetails` builds its querier with `sqlc.New(tx)` *inside* the method, so nothing injected from outside can observe whether a row was written. Test the pure part instead.

Extract the localization step into a package-level function first:

```go
// localizeDetails fills every locale for both free-text fields before the
// transaction opens. Split out of the service so it is testable without a
// database — everything past s.db.Begin needs the integration harness.
func localizeDetails(ctx context.Context, tr translation.Translator, m CultivarDetailsModel) (CultivarDetailsModel, error)
```

Then in `api/internal/cultivar/service_test.go`, add cases using a fake `translation.Translator` (the same fake shape as Task 1's, or export a test helper from that package):

1. `localizeDetails` with `growth_form` set stores the raw text in the detected locale's column and the translations in the other two.
2. A translation failure returns an error and an unusable model, so the caller returns before `s.db.Begin` is ever reached.
3. An empty `growth_form` makes no translation call and leaves all four of its columns empty.

Asserting "no row was written and no event was broadcast" needs a real database: add it to `api/internal/server/integration_test.go` (build tag `integration`, `internal/testutil` harness) or drop it. Do not claim a unit test covers it.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd api && go test ./internal/cultivar/...`
Expected: FAIL — `localizeDetails` undefined. Read the failure text; a compile error naming a *different* symbol means the edit landed somewhere unintended.

- [ ] **Step 3: Widen the model**

In `api/internal/cultivar/model.go`, replace `GrowthForm *string` and `Usage *string` on `CultivarDetailsModel` with `GrowthForm translation.Localized` and `Usage translation.Localized`. `Localized`'s zero value is four empty strings, which maps to the all-null column state — no pointer needed.

- [ ] **Step 4: Widen the DTOs**

In `api/internal/cultivar/dto.go`, replace both `GrowthForm *string` / `Usage *string` pairs (request and response) with:

```go
type LocalizedText struct {
	PT         string `json:"pt"`
	EN         string `json:"en"`
	ES         string `json:"es"`
	SourceLang string `json:"source_lang"`
}
```

The **response** uses `LocalizedText`. The **request** stays a plain `*string` — the admin sends one string, in one language, and the backend decides where it lands. Do not accept per-locale input from the client; that would let the admin UI bypass detection.

- [ ] **Step 5: Update the mappers**

In `api/internal/cultivar/mapper.go`, map the four DB columns to/from `translation.Localized` in `FromDetailsDB`, `ToDetailsCreateParams`, and `ToDetailsUpdateParams`, and `Localized` → `LocalizedText` in the response mapper. The DB columns are nullable `text`; follow whatever null-handling helper the surrounding mappers already use for the other nullable columns rather than introducing a new one.

- [ ] **Step 6: Translate in the service**

Add a `tr translation.Translator` field to `CultivarService` and take it as the fourth parameter of `NewCultivarService`.

In both `CreateCultivarDetails` and `UpdateCultivarDetails`, translate **before** `s.db.Begin(ctx)` — after the existing `validateAllIndicators` check, before the transaction opens:

```go
	// Before the transaction, never inside it: this is an external HTTP call
	// and a pgx transaction held open across it would pin a pool connection
	// for the round-trip's duration.
	growthForm, err := translation.Localize(ctx, s.tr, rawGrowthForm)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("localizing growth form: %w", err)
	}
	usage, err := translation.Localize(ctx, s.tr, rawUsage)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("localizing usage: %w", err)
	}
```

where `rawGrowthForm`/`rawUsage` are the single-language strings the handler parsed from the request. Feed the resulting `Localized` values into `m` before `ToDetailsCreateParams(m)` / `ToDetailsUpdateParams(m)`.

The rest of each method — transaction, `CreateEvent` with entity `cultivar_details`, commit, then `s.e.Broadcast(event)` — is unchanged.

- [ ] **Step 7: Wire the constructor**

In `api/internal/server/routes.go:55`, pass a client built from config. Config is reached as `s.cfg` in this method (see the existing `userauth.NewAuthService(s.queries, s.cfg)` at line 32):

```go
	translator := translation.NewDeepLClient(s.cfg.DeepLAPIKey, s.cfg.EmailTimeout)
	cultivarService := cultivar.NewCultivarService(s.pool, s.queries, eventService, translator)
```

Reusing `EmailTimeout` for the HTTP timeout avoids a second near-identical config knob; if that reads wrong to the reviewer, add a `TRANSLATION_TIMEOUT` alongside it rather than hardcoding a duration.

- [ ] **Step 8: Run the tests to verify they pass**

Run: `cd api && go test ./internal/cultivar/...`
Expected: PASS, all three `localizeDetails` cases.

- [ ] **Step 9: Run the full API verification**

Run: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`
Expected: all pass.

- [ ] **Step 10: Commit**

```bash
git add api/internal/cultivar/model.go api/internal/cultivar/dto.go \
        api/internal/cultivar/mapper.go api/internal/cultivar/service.go \
        api/internal/cultivar/service_test.go api/internal/server/routes.go
git commit -m "feat(api): auto-translate cultivar detail text on save"
```

---

### Task 4: Backfill existing rows

**Files:**
- Modify: `api/cmd/api/main.go` — add a `backfill-translations` case to the `os.Args[1]` switch (~line 111) and to the usage string, plus a `runBackfillTranslations` function beside `runMigrations`/`runSyncCORS`

**Interfaces:**
- Consumes: `translation.NewDeepLClient`, `translation.Localize`, the sqlc querier, `config.LoadConfig`.
- Produces: the subcommand `./main backfill-translations`. Nothing depends on it.

**This must NOT be a separate `cmd/` package.** `api/Dockerfile` builds exactly
one binary — `go build -o main ./cmd/api/main.go` — and copies only `/app/main`
and `internal/db/migrations` into the runtime image. A `cmd/backfill-translations`
binary would never exist in the deployed container, so Railway's Pre-deploy
Command could not call it. The existing `migrate` / `migrate-status` / `sync-cors`
subcommands are the pattern to follow.

- [ ] **Step 1: Write the backfill subcommand**

Add `runBackfillTranslations(cfg, logger)` to `api/cmd/api/main.go`, connecting the same way `runMigrations` does, then for every `cultivar_details` row where a source column is non-empty and either target column is null:

- calls `translation.Localize` on the source text,
- writes the three columns and `_source_lang` for that row,
- logs and **continues** on a per-row failure rather than aborting the run,
- prints a final summary (`rows processed`, `rows skipped`, `rows failed`).

A failed row leaves its target columns null, so re-running the command retries exactly those rows — the "and either target column is null" filter is what makes it idempotent. Say so in a comment.

Add a `-dry-run` flag that logs what would be written without writing, so the run can be inspected against production data before it mutates anything. `os.Args[1]` is the subcommand, so parse with `fs := flag.NewFlagSet("backfill-translations", flag.ExitOnError)` over `os.Args[2:]`, not the global `flag` package.

**Exit 0 unless the database itself is unreachable.** This runs as a Railway
Pre-deploy Command, where a non-zero exit aborts the whole deployment — a DeepL
outage or a quota exhaustion must not block a deploy. Per-row failures are logged
and counted; the run still exits 0 and the next deploy retries those rows. A
missing `DEEPL_API_KEY` logs a warning and exits 0 having done nothing, for the
same reason. Say so in a comment.

- [ ] **Step 2: Verify it builds**

Run: `cd api && go build ./... && go vet ./...`
Expected: success.

- [ ] **Step 3: Dry-run it against local data**

Consult the `run-sator` skill, then in a single shell invocation: `./run up -d`, `./run migrate`, `cd api && go run ./cmd/api backfill-translations -dry-run`, inspect the output, then `./run down`.
Expected: it lists the local rows it would translate and writes nothing. With a real `DEEPL_API_KEY` in `api/.env` it reports per-row plans; without one it warns and exits 0.

- [ ] **Step 4: Commit**

```bash
git add api/cmd/api/main.go
git commit -m "feat(api): add a cultivar translation backfill subcommand"
```

**Do not run this against production data as part of this plan.** Wiring it into
Railway's Pre-deploy Command (`./main migrate && ./main backfill-translations`)
is Samuel's call, in the dashboard, after the migration is deployed.

---

### Task 5: Render the viewer's locale in `app/`

**Files:**
- Modify: `app/src/features/cultivars/types/cultivarDetails.ts:11` (`growth_form`) and the `usage` field beside it
- Modify: `app/src/features/cultivars/components/CultivarDetails.tsx:235-236`
- Test: `app/src/features/cultivars/components/CultivarDetails.test.tsx:83` and `app/src/features/cultivars/components/CultivarList.test.tsx:114,144,253-257` — both build `growth_form`/`usage` fixtures as bare strings and will fail to typecheck otherwise

**Interfaces:**
- Consumes: the API response shape from Task 3 (`{pt, en, es, source_lang}`); `useLanguage()`'s `language` (values `pt`/`en`/`es`).
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Write the failing test**

In `app/src/features/cultivars/components/CultivarDetails.test.tsx`, add a case per locale using a fixture whose three variants differ:

```tsx
it.each([
  ['pt', 'Touceira'],
  ['en', 'Bunch grass'],
  ['es', 'Pasto en macolla'],
])('renders growth_form in the %s locale', async (language, expected) => {
    // Render CultivarDetails with the language provider set to `language`
    // and details.growth_form = { pt: 'Touceira', en: 'Bunch grass',
    // es: 'Pasto en macolla', source_lang: 'pt' }.
    expect(await screen.findByText(expected)).toBeInTheDocument()
})
```

Follow the existing tests in that file for how the language provider is set — do not invent a new wrapper.

Add a fourth case: when the viewer's locale variant is empty (a row mid-backfill), the `source_lang` variant renders instead of nothing. And a fifth: a legacy cached record whose `growth_form` is still a bare string renders that string.

Note `app/src/test/utils.tsx`'s `render` does not wrap in `LanguageProvider` — its assertions only match Portuguese because `LanguageContext`'s default `t` is bound to the pt dictionary. A per-locale test has to supply the provider explicitly.

- [ ] **Step 2: Run it to verify it fails**

Run: `cd app && npm test -- CultivarDetails`
Expected: FAIL — the component renders the raw object or nothing, since `growth_form` is no longer a string.

- [ ] **Step 3: Update the type and the render**

Update the details type so `growth_form` and `usage` are `{ pt: string; en: string; es: string; source_lang: 'pt' | 'en' | 'es' }`.

Add a small helper in the cultivars feature and use it for both fields:

```ts
// A row can be mid-backfill, with the viewer's locale not yet filled in;
// showing the original language beats showing an empty field. A bare string
// is a record cached in IndexedDB before this feature existed — always
// Portuguese, per the convention those rows were written under.
export function localizedText(
  value: LocalizedText | string | null | undefined,
  language: Language,
): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value[language] || value[value.source_lang] || '';
}
```

The legacy-string branch is not optional: `app/` renders cache-first from the `cultivar_details` IndexedDB store (`src/lib/db`), so on the first load after this ships every viewer sees records in the old shape until the background sync completes. This does **not** need a `DB_VERSION` bump — that is for new object stores.

Then in `CultivarDetails.tsx`:

```tsx
                        <DetailRow label={t('cultivars.growthForm')} value={localizedText(details.growth_form, language)} />
```

and the same for `usage`. `language` comes from the `useLanguage()` call the component already makes.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd app && npm test -- CultivarDetails`
Expected: PASS, all four cases.

- [ ] **Step 5: Run the full app verification**

Run: `cd app && npm test && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json && npm run lint && npm run check:tokens && npm run build`
Expected: all pass. The typecheck is what catches any other site still treating these fields as strings — and it only does so with `-p tsconfig.app.json`; bare `npx tsc --noEmit` checks nothing.

- [ ] **Step 6: Commit**

```bash
git add app/src/features/cultivars/types/cultivarDetails.ts \
        app/src/features/cultivars/components/CultivarDetails.tsx \
        app/src/features/cultivars/components/CultivarDetails.test.tsx \
        app/src/features/cultivars/components/CultivarList.test.tsx
git commit -m "feat(app): render cultivar details in the viewer's language"
```

(Add the helper's own file and the feature barrel to that list if the helper lands in a new file.)

---

### Task 6: Round-trip the original language in `admin/`

**Files:**
- Modify: `admin/src/features/cultivars/types/cultivars.ts:50` (response type), `:69` (request type), `:99` (the empty default) and **`:118`** — `growth_form: d.growth_form ?? null` in the response→request mapper is where the round-trip actually happens
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsView.tsx:47` — the read-only view renders `details.growth_form` (and `usage`) directly and breaks on the new shape
- Create: `admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsForm.test.tsx` — it does not exist yet

**Interfaces:**
- Consumes: the same response shape as Task 5.
- Produces: nothing. This is the last task.

**`DetailsForm.tsx` itself needs no round-trip logic.** It takes an
already-built `CultivarDetailsRequest` via props (`form`, `onChange`) and keeps
sending a plain string, which is correct — the backend re-detects and
re-translates on every save, and the admin must never send per-locale fields.
The selection of *which* variant to load happens one layer up, in the mapper at
`types/cultivars.ts:118`.

- [ ] **Step 1: Write the failing test**

```tsx
it('loads the field in the language the staff member originally typed, not pt', () => {
    // response.growth_form = { pt: 'Touceira', en: 'Bunch grass', es: '', source_lang: 'en' }
    // mapped into a CultivarDetailsRequest, then handed to DetailsForm.
    // Expect the input's value to be 'Bunch grass' — the original — even
    // though the admin UI itself is in Portuguese.
    expect(screen.getByLabelText(/* the resolved t('cultivarsDetails.growthForm') string */)).toHaveValue('Bunch grass')
})
```

The label comes from `t('cultivarsDetails.growthForm')`, so resolve it through the dictionary rather than hardcoding Portuguese copy. `admin/`'s test harness does wrap in `LanguageProvider` (since P5c), so `t` resolves normally here.

Prefer testing the mapper directly for the selection rule, and keep the component test to "the value the mapper produced reaches the input".

- [ ] **Step 2: Run it to verify it fails**

Run: `cd admin && npm test -- DetailsForm`
Expected: FAIL — and check the reason is the assertion, not "no test files found" (the file is new).

- [ ] **Step 3: Load and submit the source variant**

Update the admin details response type to the localized shape, leave the request type a plain string, and make the mapper at `types/cultivars.ts:118` select `value[value.source_lang]` — the staff member's own words — rather than a fixed locale. Update `DetailsView.tsx:47` to render the viewer-facing variant (`pt` for this Portuguese-first admin, falling back to `source_lang`).

Both files are in `admin/scripts/migrated-files.json`, so `npm run check:tokens` guards them — keep any markup changes on the token vocabulary.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `cd admin && npm test -- DetailsForm`
Expected: PASS.

- [ ] **Step 5: Run the full admin verification**

Run: `cd admin && npm test && ./node_modules/.bin/tsc --noEmit -p tsconfig.app.json && npm run lint && npm run check:tokens && npm run build`
Expected: all pass.

- [ ] **Step 6: Verify end to end**

Consult the `run-sator` skill, then in a single shell invocation: bring the stack up, edit a cultivar's growth form in `admin` typing **Spanish**, save, then open that cultivar in `app` with the language switched to English and confirm the English translation renders — then `./run down` in the same invocation. Requires a real `DEEPL_API_KEY` in `api/.env`.

- [ ] **Step 7: Bump the major version**

This plan changes an existing response shape, which is breaking.

Run: `./bump-version.sh major`
Expected: root `VERSION` goes `3.1.0` → `4.0.0` (check the current value first — it moves) and each subdirectory's `VERSION` is updated to match. Never hand-edit those files.

- [ ] **Step 8: Commit**

```bash
git add admin/src/features/cultivars/types/cultivars.ts \
        admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsView.tsx \
        admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsForm.test.tsx \
        VERSION api/VERSION app/VERSION admin/VERSION
git commit -m "feat(admin): edit cultivar text in its original language"
```
