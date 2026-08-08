# CLAUDE.md

> **CURRENT PROGRAM — read the spec before touching `app/` or `admin/` layout,
> theme, or navigation:**
> `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md`
> — seven phases, approved 2026-08-02, assumes no prior conversation context.
>
> **Order:** P0 BRS restricted-sell · P1 bug fixes · P2 token foundation ·
> P3 shell + adaptive nav · P4 AccountMenu · P5 component sweep ·
> P6 comparison rework.
>
> **Status 2026-08-08:** P0, P1, P2, P2.5 (visual foundation), and P3 (shell +
> adaptive nav) are on `development`. **P4 (AccountMenu) is in progress** —
> spec `specs/2026-08-07-navigation-p4-account-menu-design.md`, plan
> `plans/2026-08-07-navigation-p4-account-surface.md`, 13 tasks, executed via
> subagent-driven-development. Tasks 1–9 landed and reviewed clean: `app/`'s
> full account surface (`AccountPanel`, `AccountSurface`, tri-state theme,
> controlled `FeedbackDialog`, `/profile` deleted outright with no redirect,
> nav cut to three) plus `admin/`'s theme hook, i18n, and `AccountPanel`.
> Task 10 (`admin/`'s `AccountSurface` and its two triggers) landed and is in
> a documentation-only fix round — code already verified correct, ledger at
> `.superpowers/sdd/2026-08-07-navigation-p4-account-surface/progress.md`.
> **Remaining: Task 11** (`usePageHeader`/`PageActions` for admin's top app
> bar), **Task 12** (wire six admin pages to it), **Task 13** (Firefox
> verification + close-out, records the outcome and updates this block). P5–P6
> plans are authored just before each phase.
>
> **Locked, do not relitigate:** `/profile` is deleted outright in `app/`
> (done) and stays a real page behind an `AccountPanel` row in `admin/`
> (done); design tokens are duplicated byte-identical across both apps behind
> a CI `diff` guard, no shared package; `app/` adopts M3 adaptive navigation
> (bar → rail → drawer, done in P3); the account surface is one shape in both
> apps — identity block, rows pushing to radio detail panes, separated sign
> out, muted legal footer — content differs, structure doesn't; Sator has
> never deployed to production, so P4 deletes/renames freely with no
> backward-compat shims or redirects.
>
> **Parked, do not execute without asking:**
> `plans/2026-08-01-cultivar-details-i18n.md` and `2026-08-01-login-analytics.md`
> (plans + specs exist, reviewed, intentionally not queued).
>
> **Open debt:** a toast-fires-unconditionally guard, unreachable today but not
> co-located with its precondition.
>
> Nothing pushed to `origin/main`; `development` is ahead of its remote. Check
> `git status` rather than trusting a hash recorded here. Never merge to `main`
> unasked.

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

Domain errors centralized in `internal/my_errors`, mapped to HTTP status in `HTTPStatus` switch — always add new errors there.

Images (partner/brand/user only, not cultivar) go through `internal/image` (S3-compatible/R2), auto-triggered by owning domain's service; no public URL, fetch via `GET /images/{id}/url`.

## app/ & admin/ (Vite+React 19+TS+Chakra 3)
`npm run dev|build|lint`; `npm test` (vitest, both apps). Feature modules `src/features/<name>/{api,components,context,storage,types}`, import via barrel `index.ts`.

**One exception, which has bitten four times:** anything behind `lazy()` or a dynamic `import()` must be imported by path and must NOT be re-exported from its feature barrel. Eager code imports the barrel, so a re-export leaves the module in the entry chunk and the split silently emits no chunk — the `lazy()` still compiles and defers nothing. Verify a split in `dist/assets/`, never by reading source.

SSE (`features/events`) drives re-sync/notifications by matching `lastEvent.entity` against a literal per feature provider — **backend broadcast string and frontend check string are separately maintained literals, easy to typo-mismatch**. SSE is live-only: a client not connected when the event fires (logged out, tab closed) never sees it, and there's no catch-up on next login unless the backend persists state to read on reconnect.

`app` offline-first: IndexedDB (`src/lib/db`) cache-first render, then background sync. `DB_VERSION` bump = new object store. Any store holding brand-scoped data must stamp `sessionBrandId` and treat a mismatch as a cache-miss, per `features/brs/api.ts`. Offline availability comes from the Workbox precache (its `globPatterns` cover every built asset), **not** from `index.html`'s `modulepreload` list — taking a chunk off the preload graph removes it from the first-paint path without affecting offline. Providers mounting above the router (`CultivarsProvider`, `useStandards`) must gate their bootstrap on `sessionBrandId`, or they fire an unauthenticated request on `/sign-in` and repeat it when the brand lands.

Theme: both ramps generated in OKLCH at hue 150, and **`gray` is declared in `tokens.ts`, not inherited from Chakra** (whose default Zinc is hue 286) — `specs/2026-08-03-palette-revision-design.md`. Palette hexes are hand-duplicated in two places that paint before any token can be read: the boot screen in each `index.html`, and `CultivarDetails.tsx`'s share-image canvas. Move a ramp, move those. **Boot styles must stay inside `@layer boot`** — unlayered CSS outranks every cascade layer, so as plain rules they beat Chakra's `@layer base` and froze `body`'s background at load-time `data-boot`, stranding half the UI on the old theme after a toggle. `theme.test.ts` pins it.

Bundling: Vite's `__vitePreload` helper needs its own `manualChunks` entry (`vendor-interop`), or Rollup parks it in whichever vendor chunk needs it first and the entry drags that whole chunk eager. The `@chakra-ui`/`@zag-js`/`@emotion` grouping is measured and worth keeping. Perf history and what was measured and rejected: `git log --grep '^perf(app)'`.

i18n: Portuguese-first. Strings live in `src/i18n/translations/{pt,en,es}.ts` — all three need the key.
