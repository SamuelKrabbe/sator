# CLAUDE.md

> **CURRENT PROGRAM — read the spec before touching `app/` or `admin/` layout,
> theme, or navigation:**
> `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md`
> — seven phases, approved 2026-08-02, assumes no prior conversation context.
>
> **Order:** P0 BRS restricted-sell · P1 bug fixes · P2 token foundation ·
> P3 shell + adaptive nav · P4 AccountMenu · P4.5 Lucide → Material Symbols ·
> P5 component sweep · P6 comparison rework.
>
> **Status 2026-08-08:** P0, P1, P2, P2.5 (visual foundation), P3 (shell +
> adaptive nav) and **P4 (AccountMenu) are all landed on `development`**, none
> pushed. P4 ran all 13 tasks via subagent-driven-development plus a final
> whole-branch review; its browser verification is recorded in the spec's
> `## Outcome` section (`specs/2026-08-07-navigation-p4-account-menu-design.md`),
> which is the authority on what was checked and at which widths.
>
> Four defects surfaced only in the browser, after every jsdom suite was green —
> treat that as the standing expectation for this area, not a one-off:
> Chakra 3.33 moved the drawer/dialog backdrop's z-index onto a var that zag
> syncs from the *content*, so a `positioner: { zIndex: "modal" }` override left
> the backdrop above the panel and blurred it; `app/`'s Suporte row opened the
> feedback dialog in the same tick it closed the surface, so both sat on Ark's
> dismissable-layer stack and the closing surface's outgoing focus dismissed the
> dialog before it painted; returning to the account panel's root pane *pushed* a
> third history entry, so back went forward into the pane just left; and
> `Popover.Trigger asChild` wrapping the real button in a `<div>` made zag's
> focus-restore a silent no-op. All four are fixed.
>
> **Next: P4.5**, the Lucide → Material Symbols sweep — 45 distinct icons across
> 41 files (14 in `app/`, 27 in `admin/`), decided 2026-08-08. It runs *before*
> P5 deliberately: P5 builds the primitives that consume icons, so icons-after
> means editing the same files twice. Use tree-shaken SVG imports
> (`@material-design-icons/svg` or `material-symbols`), **not** the variable icon
> font — a 200KB+ font on an offline-first PWA means precaching it and eating
> FOIT/FOUT on a boot screen that already hand-duplicates the palette. Target
> weight 400, optical size 24, grade 0. What decided it: Lucide has no pasture
> glyph, and Sator's cultivars are forage grasses — `LuSprout` is a germinating
> seedling, `LuWheat` is a cereal head. Material has `grass`. The fill axis
> (filled = active destination) is also part of the M3 nav spec P3/P4 adopted,
> and Lucide has no fill variant, so the pill currently carries the whole
> active-state signal alone.
>
> P5–P6 plans are authored just before each phase.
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
> co-located with its precondition. Deferred out of P4's final review, all for
> P5: `ColorModeButton` defined but never rendered in both apps; `admin/`'s
> circular import `components/layout` → `AccountSurface` → `features/auth` →
> `ProfilePage` → `components/layout` (resolves today only because every binding
> in the loop is a hoisted `export function`); `navigator.clipboard.writeText`
> unawaited under an unconditional success toast in `app/`'s `AccountPanel`,
> with a `setTimeout` that has no unmount cleanup; and
> `GeneratePDFDialog` → `PdfPreviewDialog`, the one other place in either app
> where a dismissable layer opens in the same tick another closes — the same
> shape as the Suporte bug, unconfirmed in a browser, worth one Firefox check
> during P5's dialog sweep.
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
