# Negotiations, Usage Reports and PDF Share Message Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the brand owner a Google-Analytics-style console view of what sellers send to clients (negociações) and of who uses the app from where, and make the app's summary sharing and PDF messages clearer.

**Architecture:** Three batches on `development`. Batch A is app-only. Batch B adds a `negotiation` domain to the Go API (one table pair, a write endpoint for brand sessions, staff report endpoints), an offline upload queue in `app/`'s local IndexedDB database, and a reports feature in `admin/` with an in-house SVG chart. Batch C adds a daily usage ping, a raw-then-rolled-up usage store, and the Uso page on the same report layout.

**Tech Stack:** Go 1.x + pgx + sqlc + goose; Vite, React 19, TypeScript, Chakra UI 3.36.1, React Router, IndexedDB; vitest 4 + Testing Library + `fake-indexeddb`.

**Spec:** `docs/superpowers/specs/2026-10-18-negotiations-usage-reports-design.md`. Read it with this plan; it holds the owner's decisions and the exact copy.

## Global Constraints

- Order on `development`: 5.18.0 (history, already built) lands first. Then Batch A = **5.19.0**; comparison history (approved earlier, separate plan, written after 5.18.0 lands) = **5.20.0**; Batch B = **5.21.0**; Batch C = **5.22.0**. Each batch is one work commit plus one `./bump-version.sh minor` commit ("chore: bump to X"). Never hand-edit subdirectory `VERSION` copies.
- Never push, never `--force`, no `Co-Authored-By` trailer. `git add` exact paths only; a foreign staged file means stop and report.
- Brazilian law applies to every task touching client data or usage: LGPD and Marco Civil. No IP stored anywhere new. Client names and farms only reach superusers.
- Reports call a negotiation a negociação, never a venda/sale. The metrics are "Volume negociado" and "Valor negociado".
- A comparison counts by its first entry (index 0 of the stored entries, the one added first) in every total, chart and breakdown. Entry B is stored and shown on the detail page only.
- Currency per negotiation: `BRL` when the seller's app language is `pt`, else `USD`. Never converted; R$ and US$ totals are separate everywhere.
- Day and month boundaries: `America/Sao_Paulo`, applied to `delivered_at` for negotiations and to the ping's server time for usage.
- Product text Portuguese, with every key in all three of `{pt,en,es}.ts` in the app that uses it. Code, comments and docs English. Comments one line, two max, why not how. No `TODO`.
- Icons only `react-icons/md`. Theme roles, `textStyle` names, spacing `1·2·3·4·6·8·12`; touched files listed in `scripts/migrated-files.json` must pass `npm run check:tokens`, and new files are added to it.
- API: after editing `internal/db/{migrations,queries}/` run `sqlc generate`; never hand-edit `internal/db/sqlc/`. New domain errors go in `internal/my_errors` and the `HTTPStatus` switch. Writes: pgx tx, `sqlc.New(tx)`, write, `CreateEvent` in the same tx, commit, `Broadcast`. Past `s.db.Begin` is tested only through the `integration`-tagged harness (podman Postgres, `POSTGRES_SSL=false`, `-p 1`).
- Staff report routes use `staffOrForbidBrand` (a brand session gets 403, never 401). Brand write routes use `brandOnly`. Superuser status is read from the database per request (`GetUserByID`), never from the JWT claim, so a demotion takes effect at once.
- No test reaches the network. `navigator.share`, `navigator.clipboard`, `fetch` and `localStorage` are stubbed per test and restored after it.
- Anything behind `lazy()` is imported by path, never through a barrel; check `dist/assets/` after `npm run build`.
- Verification per app: `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`, `npm run lint`, `npm run check:tokens`, `npm run build`, and `source ~/.local/share/nvm/nvm.sh; nvm exec 22 npx vitest run`. API: `go build ./... && go vet ./... && go test ./... && gofmt -l .` plus the integration suite.
- Layout, focus, layering and browser-API behaviour is checked in Chromium (`playwright-chromium` skill). Clipboard plus share on WhatsApp is checked on a real Android device.
- Keep `docs/STATUS.md`, `docs/HANDOFF.md` and the component READMEs true in each batch's work commit.

## Review Focus

1. A PDF delivered under brand A, queued offline, then the device signs in as brand B: the record must upload only under a brand A session, never attributed to B. Test in Task B5.
2. The server inserts a negotiation but the response is lost, and the device retries the same id: one row, answer 200, no second event. Test in Task B2.
3. A delivery at 23:30 Brasília on the last day of a month (02:30 UTC next day) belongs to that month in totals and chart buckets. Test in Task B3.
4. A non-superuser staff user calling the list, detail, export, anonymise or `dimension=client` endpoints directly gets 403, and the Clientes scorecard comes back `null`. A superuser demoted mid-session loses access on the next request. Test in Task B3.
5. The usage rollup trigger running twice for the same month (two pings in one statement window, or a re-run) must not double the monthly days or devices. Test in Task C1.

---

## Batch A: share button and PDF message (5.19.0)

### Task A1: PDF share message builders

**Files:**
- Modify: `app/src/features/calculator/utils/shareText.ts`, `app/src/features/calculator/utils/index.ts`
- Modify: `app/src/lib/pdf/pdf.ts:267`, `app/src/lib/pdf/comparisonPdf.ts:291`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Test: `app/src/features/calculator/utils/shareText.test.ts`, `app/src/lib/pdf/pdf.test.ts`, `app/src/lib/pdf/comparisonPdf.test.ts`

**Interfaces:**
- Produces: `buildResultPdfMessage(input: ResultShareInput & { clientName: string }): string` and `buildComparisonPdfMessage(input: ComparisonShareInput & { clientName: string }): string`, both `intro + '\n\n' + summary` where summary is the existing `buildResultShareText` / `buildComparisonShareText` output.

- [ ] **Step 1: Write the failing tests.** `buildResultPdfMessage` with client "Fulano de tal", cultivar "Piatã Podium", method `throw` starts with `"Fulano de tal, segue a análise técnica da recomendação de plantio da cultivar Piatã Podium a lanço:\n\n"` and ends with the summary; `inline` gives "em linha"; a blank or whitespace client gives `"Segue a análise técnica da recomendação de plantio da cultivar Piatã Podium a lanço:"`. `buildComparisonPdfMessage` with A "BRS Zuri", B "Piatã", both `throw`: `"Fulano de tal, segue a comparação técnica das cultivares BRS Zuri e Piatã a lanço:"`; mixed methods drop the method phrase (`"…cultivares BRS Zuri e Piatã:"`). `pdf.test.ts` and `comparisonPdf.test.ts` assert `built.shareText` equals the matching builder's output for the same input.
- [ ] **Step 2: Run, expect FAIL** (`npx vitest run src/features/calculator/utils/shareText.test.ts src/lib/pdf`): builders not exported.
- [ ] **Step 3: Implement.** Keys (pt; en/es equivalents): `pdf.shareMessage` "{{client}}, segue a análise técnica da recomendação de plantio da cultivar {{cultivar}}{{method}}:", `pdf.shareMessageNoClient` "Segue a análise técnica da recomendação de plantio da cultivar {{cultivar}}{{method}}:", `comparison.pdfShareMessage` "{{client}}, segue a comparação técnica das cultivares {{a}} e {{b}}{{method}}:", `comparison.pdfShareMessageNoClient` "Segue a comparação técnica das cultivares {{a}} e {{b}}{{method}}:", `pdf.methodPhraseThrow` " a lanço", `pdf.methodPhraseInline` " em linha" (leading space so an omitted method leaves no gap). Delete `pdf.shareText` and `comparison.pdfShareText` from all three files. `buildPdfDocument` and `buildComparisonPdf` set `shareText` from the new builders; both already hold the client data, form(s), result(s) and area.
- [ ] **Step 4: Run, expect PASS**, plus `tsc` (a removed key still referenced fails the typecheck).

### Task A2: Copy the message alongside every delivery

**Files:**
- Modify: `app/src/lib/pdf/pdf.ts:275` (`shareOrDownloadFile` stays as it is: `CultivarDetails.tsx:140` shares through it and must not start copying)
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx:240-300`, `app/src/features/calculator/components/ComparisonPdfDialog.tsx`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Test: `app/src/lib/pdf/pdf.test.ts`, `GeneratePDFDialog.test.tsx`, `ComparisonPdfDialog.test.tsx`

**Interfaces:**
- Produces: `copyShareMessage(text: string): Promise<boolean>` in `lib/pdf` (bounded at 1s, never throws); `shareOrDownloadPdf(built): Promise<{ outcome: ShareOutcome; messageCopied: boolean }>`; `downloadPdfWithMessage(built): Promise<{ messageCopied: boolean }>` for the dialogs' download buttons.

- [ ] **Step 1: Write the failing tests.** `navigator.clipboard.writeText` is called with `shareText` **before** `navigator.share` (record call order); a rejected `writeText` gives `messageCopied: false` and the share still happens; `AbortError` from share still returns `outcome: 'cancelled'`. Dialog tests: after a share the success toast has description `t('pdf.messageCopiedHint')` ("Mensagem copiada. Cole na conversa se ela não aparecer.") when copied, and no description when not; the download button copies too.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Await `copyShareMessage` **before** `navigator.share`: a clipboard write needs focus and does not consume activation, while an unawaited write settling after the share sheet took focus is rejected ("Document is not focused"). A failed or timed-out write logs a warning and yields `false`. Both dialogs move to the object return.
- [ ] **Step 4: Run, expect PASS.**

### Task A3: Labelled share-summary button

**Files:**
- Modify: `app/src/features/calculator/components/SPVResult.tsx:205-229`, `app/src/features/calculator/components/ComparisonPage.tsx:148-166`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts`
- Test: `SPVCalculator.test.tsx` (or the existing result test), `ComparisonPage.test.tsx`

- [ ] **Step 1: Write the failing tests.** On the result card and the comparison page, `getByRole('button', { name: 'Enviar resumo' })` exists, and clicking it calls the existing share path; on the comparison page it is disabled while `metrics` is null.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Key `common.sendSummary`: pt "Enviar resumo", en "Send summary", es "Enviar resumen". Replace each `IconButton` with a tonal `Button` (same `secondaryContainer` styling) holding `<MdShare />` and the label, in a `Stack direction="row"` where it and the PDF trigger each take `flex="1"`; summary first, PDF last. Wrap it in the result card's existing `Pressable`.
- [ ] **Step 4: Run, expect PASS.**

### Task A4: Batch A verification, docs, commit

- [ ] Full app verification (Global Constraints). Chromium at 360×780 and 1280×800: both buttons on one row, labels unclipped, the PDF dialog still opens above the result card. If "Enviar resumo" clips at 360px, shorten the PDF trigger's label (spec rule).
- [ ] Android device (adb recipe in `docs/STATUS.md`): share a PDF to WhatsApp and record whether the caption arrives. If it does, drop the toast description (keep the copy) and say so in STATUS.
- [ ] Docs: `docs/STATUS.md` entry, `app/README.md` sharing section.
- [ ] Commit `feat(app): labelled summary button and a client message with every shared PDF`, then `./bump-version.sh minor`, commit `chore: bump to 5.19.0`.

---

## Batch B: negotiations (5.21.0)

### Task B1: Schema and queries

**Files:**
- Create: `api/internal/db/migrations/00031_add_negotiations.sql`, `api/internal/db/queries/negotiations.sql`
- Regenerate: `api/internal/db/sqlc/`

- [ ] **Step 1: Write the migration.** `negotiations`: `id UUID PRIMARY KEY` (device-generated), `partner_brand_id`/`partner_id`/`brand_id` UUID nullable with `REFERENCES … ON DELETE SET NULL`, `code TEXT NOT NULL`, `partner_name TEXT NOT NULL`, `brand_name TEXT NOT NULL`, `kind TEXT NOT NULL CHECK (kind IN ('calculation','comparison'))`, `delivery TEXT NOT NULL CHECK (delivery IN ('shared','downloaded'))`, `currency TEXT NOT NULL CHECK (currency IN ('BRL','USD'))`, `client_name TEXT NOT NULL DEFAULT ''`, `farm_name TEXT NOT NULL DEFAULT ''`, `seller_city`/`seller_state`/`seller_country TEXT NOT NULL DEFAULT ''`, `delivered_at TIMESTAMPTZ NOT NULL`, `received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`, `anonymized_at TIMESTAMPTZ`. `negotiation_items`: `negotiation_id UUID REFERENCES negotiations ON DELETE CASCADE`, `position SMALLINT CHECK (position IN (0,1))`, `cultivar_name TEXT NOT NULL`, `standard_ref TEXT NOT NULL` (standard id or `other`), `standard_name TEXT NOT NULL`, `plantation_method TEXT NOT NULL`, `quantity_mode TEXT NOT NULL`, `area_ha NUMERIC`, `volume_kg NUMERIC NOT NULL`, `value NUMERIC NOT NULL`, `calculation JSONB NOT NULL`, `PRIMARY KEY (negotiation_id, position)`. Indexes on `delivered_at`, `received_at`, `partner_id`, `brand_id`, `partner_brand_id`, `seller_state`. A statement-level `AFTER INSERT` trigger deleting `received_at < NOW() - INTERVAL '5 years'`, modelled on `00024` (comment cites the 5-year retention in the policy). Down drops all of it.
- [ ] **Step 2: Write the queries** (`:one`/`:many`/`:exec` as fits): `InsertNegotiation` (`ON CONFLICT (id) DO NOTHING RETURNING id`), `InsertNegotiationItem`, `GetPartnerBrandSnapshot(partner_brand_id)` returning code, the seller's partner (`partner_brands.partner_id`, not `brands.partner_id`, which is the brand's owner) id/name, brand id/name, and the report queries Task B3 names. Report filters are nullable params (`sqlc.narg`), dates are `date` params turned into a half-open `delivered_at` range, `>= (@from::timestamp AT TIME ZONE 'America/Sao_Paulo')` and `< ((@to + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo')`, so the index is used; buckets group by `(delivered_at AT TIME ZONE 'America/Sao_Paulo')::date` or its month, and every aggregate joins `negotiation_items` on `position = 0`. The breakdown is one query grouping by `CASE sqlc.arg(dimension)::text WHEN 'brand' THEN …` returning `key`, `label`, `state`.
- [ ] **Step 3: Run** `./run.sh migrate` against the podman database, `sqlc generate`, `go build ./...`. Expected: clean.

### Task B2: Negotiation write endpoint

**Files:**
- Create: `api/internal/negotiation/{model,dto,service,handler,validate}.go`, `validate_test.go`
- Modify: `api/internal/my_errors/*.go` (error + `HTTPStatus` case), `api/internal/server/routes.go`, `api/internal/server/integration_test.go`

**Interfaces:**
- Consumes: `loginanalytics.GeoLookuper`, `auth.ClientIP(r, trustProxy)`, B1's queries.
- Produces: `validateCreate(req CreateNegotiationRequest, now time.Time) (CreateNegotiationRequest, error)` (returns the request with `delivered_at` clamped); `(*Service).Create(ctx, partnerBrandID uuid.UUID, ip string, req CreateNegotiationRequest) (created bool, err error)`; route `POST /negotiations` (`brandOnly`); error `ErrInvalidNegotiation` → 400, code `invalid_negotiation`.

- [ ] **Step 1: Write failing unit tests** for `validateCreate`: enums rejected outside their sets; `calculation` needs exactly 1 item and `comparison` exactly 2 with positions 0 and 1; numbers must be finite and ≥ 0, `area_ha ≤ 1_000_000`, `volume_kg ≤ 1e9`, `value ≤ 1e12`; `area_ha` absent forces `volume_kg = 0` and `value = 0`; names ≤ 200 runes after trim; `calculation` ≤ 16 KiB; `delivered_at` is clamped at both ends: after `now` becomes `now`, older than 30 days becomes `now - 30 days` (a wrong device clock must not lose the record).
- [ ] **Step 2: Run** `go test ./internal/negotiation/`, expect FAIL.
- [ ] **Step 3: Implement.** Handler reads the partner-brand id from claims, the IP via `auth.ClientIP`, parses JSON, calls `Create`, answers 201 when created and 200 when the id existed. `Create` looks up geo **before** `s.db.Begin` (a failed lookup logs and stores empty geo), then in one tx: snapshot, insert (no row back means a retry: commit and return `false`, no event), items, `CreateEvent{Type: "negotiation_created", Entity: "negotiations", CreatedBy: partnerBrandID}`, commit, `Broadcast`. `negotiations` is **not** added to `brandVisibleEntities`.
- [ ] **Step 4: Integration tests:** a brand session posts one, the row and both snapshots exist; the same id again answers 200 with one row and one event; a staff session is refused; an invalid body gets 400 `invalid_negotiation`.
- [ ] **Step 5: Run** unit and integration suites, expect PASS.

### Task B3: Negotiation report endpoints

**Files:**
- Create: `api/internal/negotiation/{report,report_dto,report_query,csv}.go`, `report_query_test.go`, `csv_test.go`
- Modify: `api/internal/db/queries/negotiations.sql`, `api/internal/server/routes.go`, `integration_test.go`

**Interfaces:**
- Produces, all `staffOrForbidBrand`, all accepting `from`, `to`, `compare_from`, `compare_to` (YYYY-MM-DD) and optional `brand_id`, `partner_id`, `state`, plus a superuser-only `client` (case-insensitive exact match on the trimmed name; 403 for others):
  - `GET /reports/negotiations/summary` → `{ totals: Totals, compare_totals: Totals, series: Bucket[], compare_series: Bucket[], granularity: "day"|"month" }`, `Totals = { count, volume_kg, value_brl, value_usd, no_area, clients: number|null }` (`clients` counts distinct `lower(trim(client_name))`, non-empty; null unless superuser).
  - `GET /reports/negotiations/breakdown?dimension=brand|partner|code|city|state|cultivar|client&sort=count|volume_kg|value_brl|value_usd&page=N` → `{ rows: [{ key, label, state, count, volume_kg, value_brl, value_usd, no_area, last_at, compare: { count, volume_kg, value_brl, value_usd } }], total_rows }`, 25 per page; `client` is superuser-only. `compare` is that key's totals over the comparison range (zeros when absent); `last_at` is the row's latest `delivered_at` in the primary range (spec, Decision support).
  - Superuser-only: `GET /reports/negotiations?page=N` (list rows: id, delivered_at, client_name, farm_name, cultivar names, partner/brand names, code, city, state, volume_kg, value, currency), `GET /reports/negotiations/export` (`text/csv; charset=utf-8`, BOM, `;` separator for Excel pt-BR, one row per item, filename `negociacoes-{from}-{to}.csv`), `GET /reports/negotiations/{id}` (full record, items with `calculation`), `POST /reports/negotiations/{id}/anonymize` (clears names, sets `anonymized_at`, event `negotiation_anonymized`, broadcast), and `POST /reports/negotiations/anonymize?client=…` (every record of that client, any date, one tx; answers the count) for an LGPD art. 18 request.
- `parseReportQuery(url.Values) (ReportQuery, error)`: dates valid, `from ≤ to` and span ≤ 3 years for each of the two ranges, which may differ in length (last month against the one before is 30 days against 31); granularity from the primary range: `day` when span ≤ 62 days else `month`. Invalid → `ErrInvalidReportQuery` (400, `invalid_report_query`).

- [ ] **Step 1: Write failing unit tests** for `parseReportQuery` (each rule above, including 30-against-31-day and leap-year ranges accepted) and for CSV encoding (separator, quoting of `;` and `"`, BOM, decimal comma, and formula-injection defence: a cell starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`).
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** handlers, service and queries. Superuser check is a service method reading `GetUserByID`; missing user or not superuser is `ErrForbidden`.
- [ ] **Step 4: Integration tests** seeding negotiations directly: comparison counts only item 0's volume and cultivar; a no-area negotiation counts in `no_area` with 0 kg; BRL and USD totals stay separate; the 23:30-Brasília-on-the-31st row lands in that month; filters narrow totals; the Review Focus 4 gates (including a superuser demoted between two requests); anonymise clears names and keeps volume.
- [ ] **Step 5: Run, expect PASS.**

### Task B4: App negotiation record and queue

**Files:**
- Create: `app/src/features/negotiations/{index.ts,types/negotiation.ts,utils/buildNegotiation.ts,storage/negotiationQueue.ts,api/negotiations.ts}` and tests beside each
- Create: `app/src/features/negotiations/storage/outboxDb.ts`: a database of its own, `${appName}_outbox`, version 1, store `negotiation_queue` (keyPath `id`), copying `localDb.ts`'s open/versionchange handling. Not a bump of `_local` or `lib/db`: either would throw VersionError on a rollback.

**Interfaces:**
- Produces: `buildNegotiation(input: { kind: 'calculation'|'comparison'; delivery: 'shared'|'downloaded'; client: ClientData; language: Language; entries: Array<{ form: FormState; result: Result; standardName: string; areaHa: number | null }> }, now?: Date): NegotiationPayload` (the calculation dialog passes `spvAreaResult?.areaHa ?? null`; the comparison dialog parses each entry's `areaHa` string the way `comparisonPdf.ts` already does); `enqueueNegotiation(payload, sessionBrandId)`, `getQueuedNegotiations()`, `removeQueuedNegotiation(id)`, `pruneQueuedNegotiations(now)` (drops `queuedAt` older than 30 days); `sendNegotiation(payload)` via `fetchWithRefresh` `POST ${API_BASE}/negotiations`.

- [ ] **Step 1: Write failing tests.** `buildNegotiation`: `pt` gives `BRL`, `en`/`es` `USD`; area 12.5 with 300 kg/ha gives `volume_kg 3750` and value 12.5 × `investmentPerHectare`; no area gives `area_ha null`, 0, 0; comparison keeps entry order as positions 0 and 1; `calculation` holds the form and result and **no** client or farm. Queue: put/get/remove round-trip under `fake-indexeddb`; prune drops a 31-day-old item; `clearLocalHistory()` leaves the queue intact.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** One line at the store says why it survives sign-out (a queued send must still reach the brand it was made under).
- [ ] **Step 4: Run, expect PASS.**

### Task B5: Upload sync and recording on delivery

**Files:**
- Create: `app/src/features/negotiations/context/NegotiationSyncProvider.tsx`, its test, `app/src/features/negotiations/hooks/useRecordNegotiation.ts`, its test
- Modify: `app/src/main.tsx`, `GeneratePDFDialog.tsx`, `ComparisonPdfDialog.tsx`

**Interfaces:**
- Produces: `NegotiationSyncProvider` (modelled line for line on `FeedbackSyncProvider`: flush on brand set, on `online`, and on `requestNegotiationFlush()`); `useRecordNegotiation(): (input: Omit<BuildNegotiationInput, 'language'>) => void` which builds, enqueues under the current `sessionBrandId`, and requests a flush; failures log a warning and never surface.

- [ ] **Step 1: Write failing tests.** Provider: items stamped with another brand are skipped and kept (Review Focus 1); a 400 drops the item, a network failure keeps it and stops the pass, 401/403/408/429 keep it. Dialogs: a share or download records exactly one negotiation with the matching `delivery`; a cancelled share records none; a history reshare records one **with the stored client and farm** (record from `typedClient`, `GeneratePDFDialog.tsx:169`, never from the form's `clientData`, which is empty on a reshare; the `if (!reshare)` guard stays on `onPdfDelivered` only); the comparison dialog passes entries in the PDF's own `a`/`b` order, which is add order (`useComparisons` appends, and an edit replaces in place), so position 0 is both the first added and the PDF's A. If 5.20's comparison-history reshare exists by then, it records through the same hook.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement**, mounting the provider next to `FeedbackSyncProvider` in `main.tsx`.
- [ ] **Step 4: Run, expect PASS.**

### Task B6: Admin report foundation

**Files:**
- Create: `admin/src/features/reports/{index.ts,types/report.ts,api/negotiationReports.ts,utils/dateRange.ts,utils/reportParams.ts}` and `components/{DateRangeControl,FilterChips,Scorecards,ColumnChart,BreakdownTable}.tsx` with tests
- Modify: `admin/src/constants/navigation.ts`, `admin/src/components/layout/Sidebar.tsx:126`, `admin/src/features/auth/components/AccountPanel.tsx:274` (two `LinkRow`s under `showOffBarRows`, or the reports are unreachable below `lg`), `admin/src/App.tsx`, `admin/src/features/events/types/entities.ts`, `admin/src/i18n/translations/{pt,en,es}.ts`

**Interfaces:**
- Produces: `resolveRange(preset: 'thisMonth'|'lastMonth'|'thisYear'|'last12Months'|'custom', today: string, custom?: { from: string; to: string }, compareWith: 'previous'|'yearAgo' = 'previous'): { from; to; compareFrom; compareTo }` (`yearAgo` shifts both ends back one calendar year, clamping 02-29 to 02-28) (dates as YYYY-MM-DD; `today` from `Intl` in `America/Sao_Paulo`); `useReportParams()` keeping preset, custom dates, compare mode, filters, dimension, sort and page in the URL search params; a `CompareControl` ("Comparar com": Período anterior | Mesmo período do ano passado) beside `DateRangeControl` in `PageActions`; `ColumnChart({ series, compareSeries, granularity, metric, formatValue })`; `BreakdownTable({ rows, dimension, metric, onRowClick, page, totalRows, onPage, lastColumn? })`, with a change column for the selected metric (arrow + %, "novo" when the compare value is 0 and the current is not, "—" when both are 0) and, when `lastColumn` is set, a date column.

- [ ] **Step 1: Write failing tests.** `resolveRange`: this month on 2026-10-18 gives 10-01..10-18 against 09-01..09-18; on 2026-03-31, last month's compare clamps to February's last day; this year gives 01-01..10-18 against 2025-01-01..2025-10-18; last 12 months against the 12 before; `yearAgo` on 2026-10-18 this month gives 2025-10-01..2025-10-18, and a 2028-02-29 end clamps to 2027-02-28. `useReportParams` round-trips through the URL, compare mode included. `BreakdownTable` shows +25% for 100 against 80, "novo" for 5 against 0 and "—" for 0 against 0. `ColumnChart` renders one focusable column per bucket with an `aria-label` carrying date and value, plus a visually hidden table alternative; `BreakdownTable` row click calls `onRowClick` with the key.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** In-house SVG, no chart dependency: columns in the `primary` role, the compare series as a polyline in a muted role aligned by bucket index (day 1 over day 1), a shorter compare range simply ending early, tooltip on hover and focus. Nav: section `reports` with `nav.negotiations` (`MdOutlineRequestQuote`/`MdRequestQuote`, `/reports/negotiations`) and `nav.usage` (`MdOutlineInsights`/`MdInsights`, `/reports/usage`), both `inMobileBar: false`; Sidebar shows `sidebar.sectionReports` for it. Routes lazy, imported by path. `SSE_ENTITIES.negotiations = ["negotiations"]`.
- [ ] **Step 4: Run, expect PASS.**

### Task B7: Negociações page, list, detail, export and anonymise

**Files:**
- Create: `admin/src/features/reports/components/{NegotiationsReportPage,NegotiationsList,NegotiationDetailPage}.tsx` with tests

- [ ] **Step 1: Write failing tests.** The supporting text "Negociações são relatórios em PDF enviados ou baixados pelos vendedores. Não representam vendas concluídas." is always visible; no rendered text contains "venda"; a non-superuser sees no Clientes scorecard, no Cliente dimension, no list and no export; a superuser sees all of them; clicking a scorecard switches the chart metric; a breakdown row click adds a filter chip; every breakdown row shows "Última negociação" and the change against the comparison period; switching "Comparar com" to the year-ago period refetches with year-ago `compare_from`/`compare_to`; the US$ line appears only when `value_usd > 0`; the detail page shows "PDF enviado em …" and both items of a comparison, and anonymise asks for confirmation (`ConfirmDialog`) then shows the cleared names; a superuser's Cliente filter chip offers "Anonimizar todas deste cliente" with a confirmation naming the count; a `negotiations` SSE event refetches through `useEntitySync`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** with `usePageHeader` (detail page `backTo` the report), `PageActions` holding the date range and, for superusers, "Exportar CSV" (a fetch to a Blob, then a download link). Empty geo shows "Desconhecido". Empty client shows "Sem nome".
- [ ] **Step 4: Run, expect PASS.**

### Task B8: Privacy, legal and batch B close

**Files:**
- Modify: the nine `PRIVACY_POLICY.{pt,en,es}.md` and nine `TERMS_OF_USE.{pt,en,es}.md` copies (`docs/`, `app/src/features/legal/assets/`, `admin/src/features/legal/assets/`), both `features/legal/version.ts`, `app/src/i18n/translations/{pt,en,es}.ts` (`history.clientDataNotice`)
- Create: `docs/LEGITIMATE_INTEREST_ASSESSMENT.md` (LGPD art. 10 §3 record: purpose, necessity, balancing, safeguards), kept as the Controller's own record

- [ ] **Step 1: Policy text** (drafted 2026-10-19 in `2026-10-19-legal-batch-bc/`, full text for all three languages; 5.20 went to main first with only the comparison-history wording, so copy the draft over the nine policy copies, re-check it against what ships, and set `LEGAL_VERSION` to the commit date) covering **both** negotiations and the Batch C usage ping (so sellers re-accept once): what is collected, purpose, lawful basis (legitimate interest, art. 7 IX), who sees client data (Sator superusers), retention (negotiations 5 years; usage records 6 months, then an anonymous monthly summary per code and city), queued sends held on the device up to 30 days, and how a client asks for removal. `LEGAL_VERSION` set to the commit date in both apps. No seller obligation in the terms of use (owner's call, 2026-10-19: nobody reads them and it would trap the seller); instead the client is told by the report itself. **Step 1b:** when a PDF (calculation or comparison) carries a client or farm name, its footer adds one small line, `pdf.clientDataNotice` pt: "Nome e fazenda registrados no Sator. Privacidade: suporte.calculadoraspv@gmail.com", with en/es equivalents; the policy's section 3.2 promises this line, so it ships with negotiations or the sentence comes out. `history.clientDataNotice` pt: "O nome do cliente e a fazenda ficam registrados no Sator junto com o envio. Sem internet, o envio fica guardado neste aparelho até 30 dias, mesmo após sair da conta." with en/es equivalents.
- [ ] **Step 2: Full verification** for API, app and admin; integration suite; Chromium on both report pages at 1280 and 400 wide (tables scroll horizontally inside their own container, chart tooltips reachable by keyboard).
- [ ] **Step 3: Docs.** `docs/STATUS.md`, `docs/HANDOFF.md` (new domain, routes, retention), `api/README.md`, `admin/README.md`, `app/README.md`.
- [ ] **Step 4: Commit** `feat: record negotiations and report them in the console`, then `./bump-version.sh minor`, `chore: bump to 5.21.0`.
- [ ] **Step 5: No merge.** The owner merges once, at 5.22.0 (2026-10-19), so sellers re-accept the policy once and `main` never carries a policy describing a usage ping that has not shipped. `development` stays ahead.

---

### Task B9: Novidades and "Novo" badges (app)

Owner's request, 2026-10-19: sellers should learn what changed, in the app's language, without a dialog. Updates stay silent (`CLAUDE.md`): nothing opens on its own, nothing interrupts a seller at launch. Discovery follows Google's apps: a changelog the seller opens, a small badge while something is unseen, and a "Novo" mark on a feature that is easy to miss.

**Files:**
- Create: `app/src/features/whatsNew/{index.ts,changelog.ts,storage.ts,hooks/useWhatsNew.ts,hooks/useNewBadge.ts,components/WhatsNewPane.tsx,components/NewBadge.tsx}` with tests beside each
- Modify: `app/src/features/auth/components/AccountPanel.tsx` (pane `'whatsNew'`, a "Novidades" row above Suporte), `app/src/components/layout/Header.tsx` (dot on the account avatar), `app/src/features/history/components/HistorySurface.tsx` and the quantity-mode segmented control in `SPVCalculator.tsx` (the two "Novo" targets), `app/src/i18n/translations/{pt,en,es}.ts`, `app/scripts/migrated-files.json` (new files)

**Interfaces:**
- `changelog.ts`: `CHANGELOG: ChangelogEntry[]`, newest first, `{ id: string; date: string (YYYY-MM-DD); items: Record<Language, string[]> }`. Product text lives here, not in `{pt,en,es}.ts`, because it only grows. The first entry, `2026-10`, covers everything sellers gain since production's 5.13.3 (5.14.0 through 5.21.0, from `docs/STATUS.md`), written for a seller, one short sentence each, at most eight items, no version numbers or technical terms: for example the searchable cultivar picker, the "Meta de plantas" calculation, history with search and pins, comparisons saved to history, "Enviar resumo", the message sent with every PDF, installing the app, working offline. It must not mention negotiations or reports (the seller is told about the record by `history.clientDataNotice` and the policy, not advertised to).
- `storage.ts`: `readSeen(): string | null`, `writeSeen(id)`, key `whatsNewSeen` in `localStorage`, every access in try/catch. **First run rule:** with no `whatsNewSeen` but a `legalAcceptance` record present, the seller predates the changelog and the newest entry is unseen; with neither, the seller is new, so the newest entry is written as seen (nothing is "new" to someone who never saw the old app).
- `useWhatsNew(): { entries, hasUnseen, markSeen }`; `markSeen` writes the newest id. Text is `entry.items[language]` from `useLanguage()`, so switching language switches the list at once.
- `WhatsNewPane`: the account sheet's third pane, same header and back as `RadioPane`, entries as a date heading (month and year in the app's language via `Intl.DateTimeFormat`) and a plain list. Opening it calls `markSeen`.
- Badge: M3 small badge (a 6px dot, `error` role, no text) at the avatar's top end while `hasUnseen`, plus the same dot at the end of the "Novidades" row. The avatar's `aria-label` gains ", há novidades" (key `account.triggerUnseen`) while unseen.
- `useNewBadge(featureId: 'history' | 'plantTarget'): { isNew, markUsed }`, key `newFeatures` in `localStorage` (`{ [id]: { firstShownAt, used } }`). New only for sellers who predate the feature (same first-run rule), until the feature is used once or 30 days after it was first shown. `NewBadge` renders the dot on an icon button (history) and a small "Novo" pill (`textStyle` label, `primary` container role) beside a text control (the "Meta de plantas" segment); key `common.new`.
- i18n keys in all three languages: `account.whatsNew` ("Novidades" / "What's new" / "Novedades"), `account.triggerUnseen`, `common.new` ("Novo" / "New" / "Nuevo"), `whatsNew.empty`.

- [ ] **Step 1: Write failing tests.** Changelog: every entry has `pt`, `en` and `es` with the same number of items, ids are unique, dates descending. Storage first-run rule, both branches, and a throwing `localStorage` (no badge, no crash). Pane: lists the current language's items, switches with the language, and clears the dot on open. Header: dot and `aria-label` while unseen, neither after. `useNewBadge`: shows for a predating seller, hides after `markUsed`, hides after 30 days, never shows for a new seller. Opening history and choosing "Meta de plantas" call `markUsed`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Nothing opens by itself; no toast, no dialog.
- [ ] **Step 4: Run, expect PASS.** Check in Chromium at 360px and desktop: the avatar dot, the row dot, the pane's text in pt and en, the "Novo" pill beside the segment not wrapping it to two lines in pt.

## Batch C: usage (5.22.0)

### Task C1: Usage schema with rollup

**Files:**
- Create: `api/internal/db/migrations/00032_add_usage.sql`, `api/internal/db/queries/usage.sql`

- [ ] **Step 1: Migration.** `usage_days`: `partner_brand_id UUID REFERENCES partner_brands ON DELETE CASCADE` (raw rows live 6 months at most), `brand_id`, `partner_id UUID NOT NULL` snapshotted at ping time from the code (the seller's `partner_brands.partner_id`, not the brand owner's), `device_id UUID`, `day DATE`, `geo_city`/`geo_state`/`geo_country TEXT NOT NULL DEFAULT ''`, `browser`, `os`, `device_type TEXT NOT NULL DEFAULT ''`, `first_seen_at`, `last_seen_at TIMESTAMPTZ`, `PRIMARY KEY (partner_brand_id, device_id, day)`. Two rollups kept indefinitely, both with `partner_brand_id UUID REFERENCES partner_brands ON DELETE SET NULL` plus snapshotted `code`, `brand_id`, `partner_id`, and no device id: `usage_monthly_codes(partner_brand_id, month, days_active)` for totals, and `usage_monthly_places(partner_brand_id, month, geo_city, geo_state, days_active)` for the place breakdowns (a code active in two cities on one day counts once in the first, once per city in the second). Neither stores devices: device counts exist only in the raw window. `usage_rollup_months(month DATE PRIMARY KEY)`. A statement-level `AFTER INSERT` trigger on `usage_days` loops over the complete months (before the current `America/Sao_Paulo` month) that have `usage_days` rows; for each it first claims the month with `INSERT INTO usage_rollup_months … ON CONFLICT DO NOTHING RETURNING month` and rolls up only when the claim returned a row, so two concurrent pings cannot both roll a month up. Then it deletes `usage_days` rows older than 6 months. A comment cites Marco Civil art. 15 and the LGPD as `00024` does.
- [ ] **Step 2: Queries** `UpsertUsageDay` (`ON CONFLICT … DO UPDATE SET last_seen_at`) and the reports Task C2 names.
- [ ] **Step 3: Integration test:** seed two months of rows and insert twice, then run two inserts in concurrent transactions; the rollup exists once with correct days; rows older than 6 months are gone; rows newer remain.
- [ ] **Step 4: Run** migrate, `sqlc generate`, the test. Expected PASS.

### Task C2: Usage endpoints

**Files:**
- Create: `api/internal/usage/{dto,service,handler}.go` and tests
- Modify: `api/internal/server/routes.go`, `integration_test.go`

**Interfaces:**
- Produces: `POST /usage/ping` (`brandOnly`, body `{ device_id }`, 204; no event, no broadcast, since a ping is not an entity change); `GET /reports/usage/summary` → `{ totals: { active_codes, active_devices: number|null, days_of_use, pdfs_sent }, compare_totals, series, compare_series, granularity }`; `GET /reports/usage/breakdown?dimension=city|state|brand|partner|code|device_type|os` → rows `{ key, label, state, active_codes, devices: number|null, days_of_use, last_seen, compare: { active_codes, devices, days_of_use } }` (`compare` over the comparison range, for `BreakdownTable`'s change column); `GET /reports/usage/inactive` → codes whose seller passes `GetSellerActiveByPartnerBrandID`, created on or before `to`, with no usage in the range (`partner_name, brand_name, code, last_seen|null`). All reports `staffOrForbidBrand`, same query params and parser as B3.
- Rule: any month that starts before the raw-window cutoff reads the rollups (a straddling month's raw rows are already partly purged); later months read `usage_days`. When `from` falls before the raw window, `active_devices` and `devices` are `null` and the `device_type`/`os` dimensions answer 400; the UI shows "—" with "Disponível só para os últimos 6 meses" and disables those two dimensions. `pdfs_sent` is the negotiation count for the same range and filters.

- [ ] **Step 1: Failing tests** (unit for the source-split rule as a pure function `splitBySource(q, rawCutoff) (rollup, raw *DateRange)`; integration for ping upsert, geo from IP, inactive list, null devices across the cutoff).
- [ ] **Step 2–4:** run red, implement, run green.

### Task C3: App usage ping

**Files:**
- Create: `app/src/features/usage/{index.ts,api/usage.ts,hooks/useUsagePing.ts}` and test
- Modify: `app/src/App.tsx` (call the hook inside the protected `Layout`, under `<AppShell>`, where the session brand is known)

- [x] **Step 1: Failing tests.** With a brand session it posts once on mount and stores `usage-ping:{brandId}` = today's local date; a second mount the same day posts nothing; `visibilitychange` to visible on a new day posts; a failed post stores nothing; `usage-device-id` is created once and reused; a throwing `localStorage` still posts with a per-session id.
- [x] **Step 2–4:** run red, implement, run green.

### Task C4: Uso page

**Files:**
- Create: `admin/src/features/reports/api/usageReports.ts`, `components/{UsageReportPage,InactiveCodesTable}.tsx` with tests

- [x] **Step 1: Failing tests.** Scorecards Códigos ativos, Aparelhos ativos, Dias de uso, PDFs enviados (the last links to `/reports/negotiations` with the same range); null devices render "—" with the hint; "Sem uso no período" lists the inactive codes; dimension switch refetches.
- [x] **Step 2–4:** run red, implement on Task B6's components, run green.

### Task C5: Batch C close

- [x] Full verification for API, app and admin; integration suite; Chromium on the Uso page; a real device opening the app twice in a day posts one ping (check the row in the podman database or the dev API).
- [x] Docs: STATUS, HANDOFF, READMEs. The policy already covers usage (B8); confirm the text matches what shipped.
- [x] Commit `feat: daily usage signal and the usage report`, then `./bump-version.sh minor`, `chore: bump to 5.22.0`.
- [x] Merge. No legal gate: the owner has no lawyer and will not hire one (2026-10-19). After the comment pass and the final review, once CI is green on `development`, fast-forward `main` to it for the owner to push.
