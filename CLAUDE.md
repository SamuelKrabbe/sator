# CLAUDE.md

> **CURRENT PROGRAM — read the spec before touching `app/` or `admin/`
> layout, theme, or navigation.**
>
> `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md`
> is the entry point for a seven-phase navigation + design-system program,
> approved 2026-08-02. It carries the full defect list, the target design
> for both apps, and the per-phase rationale. It assumes no prior
> conversation context.
>
> **Execution order — P0 → P1 → P2 → P3 → P4 → P5 → P6:**
> P0 Plan 3 (BRS restricted-sell) · P1 bug fixes · P2 token foundation ·
> P3 shell + adaptive nav · P4 AccountMenu · P5 component sweep ·
> P6 comparison rework.
>
> **Progress as of 2026-08-03:** P0, P1, P2 and an interposed P2.5 (visual
> foundation — Inter Variable, seven type roles, radii, focus ring, Lucide
> consolidation) are landed on `development`. **P3 is next and has both a
> spec and a plan written but not started:**
> `docs/superpowers/specs/2026-08-03-navigation-p3-shell-adaptive-nav-design.md`
> and `docs/superpowers/plans/2026-08-03-navigation-p3-shell-adaptive-nav.md`,
> 8 tasks. Read the spec's §3 first — it reverses a drafting assumption and
> records why. P4–P6 plans are still authored just before each phase runs,
> because each depends on what the previous one actually lands.
>
> **Three locked decisions, do not relitigate:** `app/`'s `/profile` route
> is deleted and folds into an avatar-triggered account sheet; design tokens
> are duplicated byte-identical across both apps behind a CI `diff` guard
> (no shared package); `app/` adopts M3 adaptive navigation (bar → rail →
> drawer), deleting `DesktopNav.tsx`.
>
> **Palette was rebuilt 2026-08-03**, after P2.5 and independently of the
> phases: `docs/superpowers/specs/2026-08-03-palette-revision-design.md`.
> Both ramps are now generated in OKLCH at a fixed hue of 150, and **`gray` is
> declared in `tokens.ts` rather than inherited from Chakra** (whose default is
> Zinc, hue 286). Two couplings a fresh session will not guess: the boot screen
> in each `index.html` duplicates four palette hexes by hand because it paints
> before any token can be read, and `CultivarDetails.tsx` hardcodes neutrals for
> its share-image canvas for the same reason. Move a ramp, move those too.
> **Those boot styles must stay inside `@layer boot`** — unlayered CSS outranks
> every cascade layer, so as plain rules they beat Chakra's `@layer base` and
> froze `body`'s background at whatever `data-boot` said on load, leaving half
> the UI on the old theme after a toggle until a reload. A test in
> `theme.test.ts` pins this.
>
> **A perf pass ran 2026-08-03**, unrelated to the phases and driven by
> measurement rather than intuition. First-paint critical path went 468 KB to
> 328 KB gzip (jsPDF out of the entry's static graph, `react-markdown` out via
> the barrel rule below); a cold authenticated mount went from two of every
> request to one; and opening the cultivar drawer stopped re-rendering the whole
> grid four times. What did **not** pay, so don't retry it: splitting the small
> routes (~4 KB, reverted — only `LegalPage` stays lazy, because it carries the
> markdown pipeline) and ungrouping the Chakra vendor chunks. Chakra's ~122 KB
> gzip is genuinely used by the first screen; reducing it is a design change,
> not a build change.
>
> **Known non-blocking item not yet absorbed into the spec:** a
> toast-fires-unconditionally guard that's unreachable today but not
> co-located with its precondition. (The two `useComparisons` items that used
> to sit here were closed 2026-08-03 — `clearComparisons` has direct tests and
> `readArrayFromStorage` now type-checks each element, not just its keys.)
>
> **Deliberately parked, do not execute without asking:**
> `docs/superpowers/plans/2026-08-01-cultivar-details-i18n.md` and
> `2026-08-01-login-analytics.md` (plans+specs exist, reviewed, intentionally
> not queued).
>
> Nothing pushed to `origin/main`. `development` is ahead of
> `origin/development` — check `git status` rather than trusting a commit
> hash recorded here. Never merge to `main` unasked.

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
`npm run dev|build|lint`; `npm test` (vitest, both apps). Feature modules `src/features/<name>/{api,components,context,storage,types}`, import via barrel `index.ts` only — **with one exception that has bitten four times: anything behind `lazy()` or a dynamic `import()` must be imported by path and must NOT be re-exported from its feature barrel.** Eager code imports these barrels, so a re-export puts the module back in the entry chunk and the split silently yields no chunk at all — the `lazy()` still compiles, still runs, and defers nothing. Confirmed instances: `CultivarDetails`, the route components, `MarkdownViewer` (which dragged `react-markdown` + `remark-gfm` into the entry via `AcceptTerms`), and `GeneratePdfDialog`. Verify a split landed by checking `dist/assets/` for the chunk, never by reading the source.

Two other bundling facts worth not rediscovering: Vite's `__vitePreload` helper needs its own `manualChunks` entry (`vendor-interop`) or Rollup parks it inside whichever vendor chunk needs it first — it landed in `pdf-core`, and the entry importing that one helper preloaded all of jsPDF. And grouping `@chakra-ui`/`@zag-js`/`@emotion` into manual chunks was measured and is **worth keeping**: ungrouping saved 2 KB and merged 200 KB of vendor code into the entry, so every deploy would invalidate it.

Both apps' SSE (`features/events`) drives re-sync/notifications by matching `lastEvent.entity` to literal string per feature provider — **broadcast entity string (backend) and frontend check string separately maintained literals, easy to typo-mismatch**. SSE live-only: client not connected when event broadcasts (logged out, tab closed) never sees it, no catch-up on next login unless backend persists state for it to read on reconnect — don't assume SSE-triggered toast/notification survives session gap.

`app` offline-first: IndexedDB (`src/lib/db`) cache-first render, then background sync from network. `DB_VERSION` bump = new object store. Any store holding brand-scoped data must stamp `sessionBrandId` and treat a mismatch as a cache-miss, per the pattern in `features/brs/api.ts`.

Offline availability comes from the Workbox precache, whose `globPatterns` cover every built asset — **not** from `index.html`'s `modulepreload` list. Moving a chunk out of the preload graph does not make it unavailable offline; it only takes it off the first-paint critical path. Providers that mount above the router (`CultivarsProvider`, `useStandards`) must gate their bootstrap on `sessionBrandId`, or they fire an unauthenticated round trip on `/sign-in` and repeat it when the brand lands.

i18n: check `src/i18n/locale.ts` before adding user-facing strings (Portuguese-first).
