# CLAUDE.md

> Whole-system documentation, written for someone with no branch context:
> **`docs/HANDOFF.md`**, plus a README per component. Keep them true when
> behaviour changes; they are the handoff deliverable, not working notes.
>
> **Comments are one line, two at most.** Why and what, never how. Anything
> longer belongs in the component's README. Full rule in **`docs/COMMENTS.md`**;
> swept across all three components on 2026-08-16 — don't reintroduce narration.
>
> Branch state, program phases, open debt and parked plans: **`docs/STATUS.md`**.
> Read it before touching `app/`/`admin/` layout, theme or navigation. Nothing is
> merged to `origin/main`; `development` pushes to its own remote branch.
>
> **Locked, do not relitigate:** `/profile` deleted in `app/`, a real page behind
> an `AccountPanel` row in `admin/`; design tokens duplicated byte-identical
> across both apps behind a CI `diff` guard, no shared package; `app/` uses M3
> adaptive navigation (bar → rail → drawer); the account surface is one shape in
> both apps (identity block, rows pushing to radio detail panes, separated sign
> out, muted legal footer) — content differs, structure doesn't; never deployed to
> production, so delete and rename freely, no back-compat shims.
>
> **jsdom green is not evidence.** Ten defects appeared only in a real browser
> after every suite passed, nearly all in dismissable-layer, focus, stacking,
> portal-timing or paint-order code. Anything of that shape needs Chromium via the
> `playwright-chromium` skill. `docs/STATUS.md` lists what is owed one.

Sator: platform calc SPV (Sementes Puras Viáveis) for agri clients. Monorepo, no
shared package — conventions are parallel, not common.

- `api/` — Go (REST, Postgres/sqlc, JWT). Source of truth for business rules.
- `app/` — customer React app (calculator, cultivars, PDF, offline PWA).
- `admin/` — admin React app (cultivars, partners + brands, users, roles).
- `docs/` — legal docs, `STATUS.md`, `superpowers/{specs,plans}`.

The Go→Spring Boot move was abandoned on 2026-08-16 and `spring-api/` deleted.
Go is the backend; don't propose or scaffold a replacement.

Product docs Portuguese; code (identifiers/DB/routes) English. Out of scope
unless asked: payments, public self-registration, native mobile, multi-tenancy.

## Versioning
Root `VERSION` is source of truth; `./bump-version.sh [major|minor|patch]` (and
the negative forms) copies it down. Never hand-edit subdir copies. API major →
route prefix `/api/v{major}`, so a major is breaking and forces a frontend
redeploy. Bump when the breaking change lands, not at ship.

## api/ (Go)
`./run.sh` (Podman postgres + `go run`), `./run.sh migrate`, `go build ./...`,
`go vet ./...`, `go test ./...`. Config via `.env` (copy `example.env`). After
editing `internal/db/{migrations,queries}/` run `sqlc generate` from `api/`;
never hand-edit `internal/db/sqlc/`.

- `cmd/api/main.go` → `server.InitServer` → `MapHandlers` (`internal/server/routes.go`)
  is the composition root; everything wired by hand, no DI.
- Each `internal/<domain>/` is handler/service/model+mapper/dto.
- Writes: pgx tx → `sqlc.New(tx)` querier → write → `CreateEvent` in the same tx
  → commit → `Broadcast` only after the commit succeeds. Never hold a tx open
  across an external HTTP call.
- Two non-interchangeable auth systems, `internal/user/auth` (staff) and
  `internal/partner_brands/auth`, both on `internal/auth`. A new subject type
  means extending the branching in `routes.go`, `handleSessionRefresh` and
  `handleSessionMe`.
- Domain errors live in `internal/my_errors` and must be added to the `HTTPStatus`
  switch. Responses carry a machine-readable `code`; frontends branch on that,
  never on message text.
- Images (partner/brand/user only) go through `internal/image` (S3-compatible,
  R2/MinIO), triggered by the owning domain's service. No public URL — fetch via
  `GET /images/{id}/url`.
- The image runs as `appuser` in a root-owned `/app`, so anything that writes to
  disk (`internal/geoip`'s database download) needs its directory created and
  chowned in the `Dockerfile`, or it fails silently at startup.
- Changing a brand's `code` revokes that brand's refresh tokens in the same tx —
  the code is its only credential. Live access tokens still run out their expiry.
- `internal/cultivar/species.go` holds the 19 accepted binomials.
  **`species_genus` is a trade name, not the binomial's first word** — it diverges
  for Urochloa/Brachiaria and Megathyrsus/Panicum. Never parse the binomial; read
  the field or `GET /cultivars/species`. Genus and label come from `LookupSpecies`
  at map time, never stored. `species: ""` normalizes to `NULL` on both writes.
- `cultivar_details.growth_form` and `.usage` are **stored per locale**
  (`*_pt`/`*_en`/`*_es` plus `*_source_lang`) and filled by DeepL through
  `internal/translation` on every write. The translation runs in
  `localizeDetails` *before* `s.db.Begin` — never inside the tx. A nil field
  pointer stays nil so `COALESCE` leaves the columns alone; a non-nil empty
  string clears them. Both frontends must handle the pre-i18n shape: a bare
  string is an old cached record and is Portuguese.
- There is **no fake querier or pgx-tx harness**. Anything past `s.db.Begin` is
  only testable through the `integration`-tagged `internal/testutil` harness
  against a real Postgres; unit tests must target extracted pure functions.

## app/ & admin/ (Vite + React 19 + TS + Chakra 3, both pinned to `3.36.1`)
`npm run dev|build|lint|test|check:tokens|check:csp`. Feature modules
`src/features/<name>/{api,components,context,storage,types}`, imported via the
barrel `index.ts`.

- **Typecheck with `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`** (or
  `npm run build`, which is `tsc -b`). Bare `npx tsc --noEmit` resolves the
  solution-style `tsconfig.json` (`"files": []`) and prints "No errors found"
  having checked nothing.
- **Anything behind `lazy()`/dynamic `import()` must be imported by path and not
  re-exported from its feature barrel** — has bitten four times. Eager code pulls
  the barrel, so the split silently emits no chunk while still compiling. Verify
  in `dist/assets/`, never by reading source.
- SSE (`features/events`) matches `lastEvent.entity` against a literal per
  provider; **the backend broadcast string and the frontend check string are
  separately maintained and easy to typo-mismatch**. SSE is live-only — a client
  offline when the event fires never catches up.
- `app/` is offline-first: IndexedDB (`src/lib/db`) renders cache-first, then
  syncs. `DB_VERSION` bump = new object store. Brand-scoped stores must stamp
  `sessionBrandId` and treat a mismatch as a cache miss (`features/brs/api.ts`).
  **Cached records predate new fields — handle absent and old shapes, not just
  null.** Offline availability comes from the Workbox precache, not `index.html`'s
  `modulepreload` list. Providers above the router (`CultivarsProvider`,
  `useStandards`) must gate their bootstrap on `sessionBrandId` or they fire
  unauthenticated on `/sign-in`.
- Service workers use `registerType: 'prompt'` + `injectRegister: null` through
  each app's `src/lib/pwa.ts`; `autoUpdate` needed two refreshes to show a deploy.
  **Reload only once the new worker reports `activated`** — a timed reload comes
  back on the old precache and re-offers the same update forever.
- i18n is Portuguese-first: `src/i18n/translations/{pt,en,es}.ts`, all three need
  the key. `app/src/test/utils.tsx`'s `render` does **not** wrap in
  `LanguageProvider` — its assertions match pt only because the default `t` is
  bound to the pt dictionary. `admin/`'s harness does wrap.

### Theme and tokens
Both ramps are OKLCH at hue 150, and **`gray` is declared in `tokens.ts`, not
inherited from Chakra** (default Zinc is hue 286) —
`specs/2026-08-03-palette-revision-design.md`. Palette hexes are hand-duplicated
where nothing can read a token yet: each `index.html`'s boot screen and
`CultivarDetails.tsx`'s share-image canvas. Move a ramp, move those. Each
`vercel.json`'s CSP pins that boot **script** by `sha256-` of the built file, so
editing it without recomputing white-screens the deploy — `npm run check:csp`
(CI, after the build) prints the replacement. **Boot styles must stay inside
`@layer boot`** — unlayered CSS outranks every cascade layer and froze `body`'s
background at load-time `data-boot`; `theme.test.ts` pins it.

Use the roles in `theme/semantic.ts` (`warningContainer`/`onWarningContainer`,
`logoPlate`/`onLogoPlate`, …), never hand-picked scale steps — a repeat review
finding. Screens read `textStyle` (`pageTitle`/`sectionTitle`/`cardTitle`/`body`/
`bodySm`/`label`/`metric`) and role radii (`control`/`surface`/`indicator`/
`indicatorLarge`/`sheet`) — never `fontSize`, `<Heading size>`, a t-shirt or raw
px radius. Spacing is `1 · 2 · 3 · 4 · 6 · 8 · 12` or `gutter`/`stack`/`section`.
Each app's `npm run check:tokens` enforces this in CI **only for files in its own
`scripts/migrated-files.json`** — add a file to the allowlist in the commit that
migrates it. `density.ts` and `recipes.ts` are per-app and deliberately outside
the byte-identical guard, which covers `tokens.ts`, `semantic.ts`, `springs.ts`
and `theme.test.ts`.

### Overlays, portals and motion
- `motion` rewrites `borderRadius` inline every layout-projection frame and parses
  it as a number, so `var(--chakra-radii-*)` reads as 0 and paints square. Resolve
  with `useToken` first — `NavigationIndicator.tsx`.
- **`size="full"` does not give a full-screen dialog:** `theme/recipes.ts`'s
  dialog `base` (positioner `pt` 10vh/20vh, 4-unit side padding, `maxH`
  `calc(80vh - 2rem)`/`76vh`) beats the size variant. Set the geometry explicitly
  on positioner *and* content — `PdfPreviewDialog.tsx`.
- **A childless `Dialog.CloseTrigger` renders an empty square.** Wrap a real
  `CloseButton` with `asChild`. Every dialog in both apps is clean as of
  2026-08-15 — it caught ten `admin/` dialogs at once, so check any new one.
- **Ark portals dialog content a commit *after* `open` flips**, so an effect keyed
  on `open` finds a `useRef` still null and never reruns. Measure portalled content
  — and attach non-passive listeners to it — with a state-backed callback ref
  (`PdfPreviewDialog.tsx`, `useSheetDragDismiss.ts`). **That callback ref must
  ignore the `null`:** Ark composes a new ref every render, so React detaches and
  reattaches constantly, and treating a detach as an unmount reset drag state on
  every pointermove.
- Touch gestures the browser may also want (drag-to-dismiss) need `touch-action`
  set on the drag zone *and* a non-passive `touchmove`; `touch-action` latches at
  gesture start, and React attaches `touchmove` passively.
- A dismissable layer opened in the same tick another closes is dismissed before
  it paints — both sit on Ark's stack.
- `Popover.Trigger asChild` clones its child and passes id/ref/onClick as props; a
  child that drops them opens nothing, and wrapping the button in a `<div>` makes
  zag's focus-restore a silent no-op.
- Don't override `positioner: { zIndex: "modal" }`: since Chakra 3.33 zag syncs
  the backdrop's z-index from the *content*, leaving the backdrop above the panel.

### Browser verification
Chromium via `~/.claude/skills/playwright-chromium/SKILL.md`; install builds
through the driver's own CLI, never `npx playwright install`. A Playwright
*element* screenshot clips at the scroll container, so a half-painted canvas in
one is an artifact. To check a generated PDF, dump the bytes and render with
`pdftoppm` rather than trusting the in-app viewer.

### Bundling
Vite's `__vitePreload` helper needs its own `manualChunks` entry
(`vendor-interop`) in `app/vite.config.ts`, or Rollup parks it in a vendor chunk
and the entry drags that chunk eager. The `@chakra-ui`/`@zag-js`/`@emotion`
grouping is measured. History: `git log --grep '^perf(app)'`.

### admin/ specifics
Page actions are not rendered by the page: it calls `usePageHeader(titleKey)` and
portals controls through `PageActions` into `PAGE_ACTIONS_SLOT_ID`
(`components/layout/PageHeaderContext.tsx`). Below `md` they collapse into icon
triggers over the 52px header row (`HeaderActionOverlay.tsx`), which is why the
header is `position="relative"`. Branch there with
`useBreakpointValue(..., { ssr: false })` and one early return, never a CSS
`display` toggle — two mounted surfaces mark each other `aria-hidden` via zag's
`hideOthers()`. Order is search, filter, create, slots omitted when empty. Every
select is `components/ui/AppSelect.tsx`, never `NativeSelect`.

## Working rules
- Never merge to `main`, never push, never `--force`, never commit unasked.
- **Multiple agents share one working tree:** scope every `git add` to the exact
  paths changed, or you sweep a sibling's staged work into your commit. An
  implementer that finds a foreign file reports it and stops; history repair is
  the coordinator's job. Both halves come from real damage on this branch.
- Run tests red first and check the *reason* they fail — three P5a tests passed
  against nothing.
- Comments carry the why, not the how; short, only where the code isn't
  self-evident. No `TODO` placeholders in delivered work.
