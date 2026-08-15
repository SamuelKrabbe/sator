# CLAUDE.md

> **Branch status, current program, open debt, parked plans: `docs/STATUS.md`.**
> Read it before touching `app/` or `admin/` layout, theme or navigation, and
> before assuming anything about what has landed. Nothing is pushed to
> `origin/main`; `development` is ahead of its remote. Never merge to `main`
> unasked.
>
> **Locked, do not relitigate:** `/profile` is deleted outright in `app/` and
> stays a real page behind an `AccountPanel` row in `admin/`; design tokens are
> duplicated byte-identical across both apps behind a CI `diff` guard, no shared
> package; `app/` uses M3 adaptive navigation (bar → rail → drawer); the account
> surface is one shape in both apps — identity block, rows pushing to radio
> detail panes, separated sign out, muted legal footer — content differs,
> structure doesn't; Sator has never deployed to production, so delete and
> rename freely, no backward-compat shims or redirects.
>
> **jsdom green is not evidence.** Seven defects and counting appeared only in
> a real browser after every suite passed, nearly all in dismissable-layer,
> focus, stacking or paint-order code — P5b alone produced three, two of them
> paint-order and one a type-scale slip that was assertable and simply never
> asserted. Anything of that shape needs a real-browser check —
> Chromium, via the `playwright-chromium` skill. `docs/STATUS.md` lists what is
> currently owed one.

Sator: platform calc SPV (Sementes Puras Viáveis) for agri clients. Monorepo, 3 independent components (no shared package, conventions parallel only):

- `api/` — Go backend (REST, Postgres/sqlc, JWT). Source of truth for business rules.
- `app/` — customer React app (calculator, cultivar lookup, PDF, offline PWA).
- `admin/` — admin React app (cultivars, partners + brands, users, superuser roles).
- `docs/` — legal docs, not code.

Domain language Portuguese in product docs; codebase (identifiers/DB/routes) English.

Out of scope unless explicitly asked: payments, public self-registration, native mobile, multi-tenancy.

## Versioning
Root `VERSION` file source of truth. `./bump-version.sh [major|minor|patch|-major|-minor|-patch]` copies to each subdir's VERSION. Never hand-edit those. API major version → route prefix `/api/v{major}`; frontends read matching version to build `API_BASE`. Bump API major = breaking, needs frontend redeploy.

## api/ (Go)
`./run.sh` (starts Podman postgres + `go run`), `./run.sh migrate`, `go build ./...`, `go vet ./...`, `go test ./...`. Config via `.env` (copy `example.env`). Edit migrations/queries → `sqlc generate` from `api/`; never hand-edit `internal/db/sqlc/`.

Entry `cmd/api/main.go` → `server.InitServer` → `MapHandlers` (`internal/server/routes.go`) composition root — everything wired manually, no DI. Each domain (`internal/<domain>/`) follows handler/service/model+mapper/dto layering. Writes: pgx transaction → sqlc tx-scoped querier → write → insert `events` row (same tx) → commit → broadcast via SSE (`internal/sse`) only after commit succeeds.

Two separate, non-interchangeable auth systems: `internal/user/auth` (staff) and `internal/partner_brands/auth` (partner-brand), both on shared `internal/auth`. New subject types need extending branching in `routes.go`, `handleSessionRefresh`, `handleSessionMe`.

Domain errors centralized in `internal/my_errors`, mapped to HTTP status in `HTTPStatus` switch — always add new errors there. Error responses also carry a machine-readable `code`; frontends branch on that, never on message text.

Images (partner/brand/user only, not cultivar) go through `internal/image` (S3-compatible/R2), auto-triggered by owning domain's service; no public URL, fetch via `GET /images/{id}/url`.

Cultivar species: `internal/cultivar/species.go` holds the 19 accepted binomials. **`species_genus` is a trade name, not the binomial's first word** — it diverges for Brachiaria/Urochloa and Panicum/Megathyrsus, so never parse the binomial to derive a genus; read the field or `GET /cultivars/species`. Genus and label are computed at map time via `LookupSpecies`, never stored. `species: ""` normalizes to `NULL` on both write paths.

## app/ & admin/ (Vite+React 19+TS+Chakra 3)
`npm run dev|build|lint`; `npm test` (vitest, both apps). Feature modules `src/features/<name>/{api,components,context,storage,types}`, import via barrel `index.ts`.

**One exception, which has bitten four times:** anything behind `lazy()` or a dynamic `import()` must be imported by path and must NOT be re-exported from its feature barrel. Eager code imports the barrel, so a re-export leaves the module in the entry chunk and the split silently emits no chunk — the `lazy()` still compiles and defers nothing. Verify a split in `dist/assets/`, never by reading source.

SSE (`features/events`) drives re-sync/notifications by matching `lastEvent.entity` against a literal per feature provider — **backend broadcast string and frontend check string are separately maintained literals, easy to typo-mismatch**. SSE is live-only: a client not connected when the event fires (logged out, tab closed) never sees it, and there's no catch-up on next login unless the backend persists state to read on reconnect.

`app` offline-first: IndexedDB (`src/lib/db`) cache-first render, then background sync. `DB_VERSION` bump = new object store. Any store holding brand-scoped data must stamp `sessionBrandId` and treat a mismatch as a cache-miss, per `features/brs/api.ts`. Cached records predate new fields — handle absent, not just null. Offline availability comes from the Workbox precache (its `globPatterns` cover every built asset), **not** from `index.html`'s `modulepreload` list — taking a chunk off the preload graph removes it from the first-paint path without affecting offline. Providers mounting above the router (`CultivarsProvider`, `useStandards`) must gate their bootstrap on `sessionBrandId`, or they fire an unauthenticated request on `/sign-in` and repeat it when the brand lands.

Theme: both ramps generated in OKLCH at hue 150, and **`gray` is declared in `tokens.ts`, not inherited from Chakra** (whose default Zinc is hue 286) — `specs/2026-08-03-palette-revision-design.md`. Palette hexes are hand-duplicated in two places that paint before any token can be read: the boot screen in each `index.html`, and `CultivarDetails.tsx`'s share-image canvas. Move a ramp, move those. **Boot styles must stay inside `@layer boot`** — unlayered CSS outranks every cascade layer, so as plain rules they beat Chakra's `@layer base` and froze `body`'s background at load-time `data-boot`, stranding half the UI on the old theme after a toggle. `theme.test.ts` pins it. Use the semantic roles in `theme/semantic.ts` (`warningContainer`/`onWarningContainer` and friends) rather than hand-picking raw scale steps — that has been a repeat review finding.

Token vocabulary (P5): screens read `textStyle` (`pageTitle`/`sectionTitle`/`cardTitle`/`body`/`bodySm`/`label`/`metric`) and the role radii `control`/`surface`/`indicator`/`indicatorLarge`/`sheet` — never `fontSize`, `<Heading size>`, a t-shirt radius or a raw px one. Each app has its own `scripts/check-migrated-tokens.mjs` (`npm run check:tokens`, wired into CI), enforcing that plus the spacing scale, but **only for files listed in its own `scripts/migrated-files.json`** — every screen in both apps is listed since P5c; a repo-wide check is not what either runs. Add a file to the allowlist in the same commit that migrates it. Spacing comes from `1 · 2 · 3 · 4 · 6 · 8 · 12` or `gutter`/`stack`/`section`; per-app sizes are in `theme/density.ts`, which is deliberately outside the byte-identical guard.

**`motion` and `borderRadius`:** motion rewrites `borderRadius` inline on every layout-projection frame and parses it as a number, so a `var(--chakra-radii-*)` reads as 0 and the element renders square. Resolve the token with `useToken` before handing it to a `motion.div` — `NavigationIndicator.tsx`.

Bundling: Vite's `__vitePreload` helper needs its own `manualChunks` entry (`vendor-interop`), or Rollup parks it in whichever vendor chunk needs it first and the entry drags that whole chunk eager. The `@chakra-ui`/`@zag-js`/`@emotion` grouping is measured and worth keeping. Perf history and what was measured and rejected: `git log --grep '^perf(app)'`.

i18n: Portuguese-first. Strings live in `src/i18n/translations/{pt,en,es}.ts` — all three need the key.

`admin/` page actions do not live in the page: each page calls `usePageHeader(titleKey)` and portals its controls through `PageActions` into the header's `PAGE_ACTIONS_SLOT_ID` (`components/layout/PageHeaderContext.tsx`). Below `md` they collapse to icon triggers that expand over the 52px header row (`components/ui/HeaderActionOverlay.tsx`), which is why the header is `position="relative"`. Breakpoint branching there uses `useBreakpointValue(..., { ssr: false })` with a single early return, never a CSS `display` toggle — two simultaneously-mounted surfaces mark each other `aria-hidden` through zag's `hideOthers()`.

**Multiple subagents in one working tree:** scope every `git add` to the exact paths changed — a broad `git add` sweeps a sibling's staged work into your commit. A subagent that finds a foreign file in its own commit reports it and stops; cross-component history repair belongs to the coordinator, never the implementer. Both halves come from real damage on this branch.
