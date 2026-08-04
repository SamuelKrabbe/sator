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
`npm run dev|build|lint`; `npm test` (vitest, both apps). Feature modules `src/features/<name>/{api,components,context,storage,types}`, import via barrel `index.ts` only.

Both apps' SSE (`features/events`) drives re-sync/notifications by matching `lastEvent.entity` to literal string per feature provider — **broadcast entity string (backend) and frontend check string separately maintained literals, easy to typo-mismatch**. SSE live-only: client not connected when event broadcasts (logged out, tab closed) never sees it, no catch-up on next login unless backend persists state for it to read on reconnect — don't assume SSE-triggered toast/notification survives session gap.

`app` offline-first: IndexedDB (`src/lib/db`) cache-first render, then background sync from network. `DB_VERSION` bump = new object store. Any store holding brand-scoped data must stamp `sessionBrandId` and treat a mismatch as a cache-miss, per the pattern in `features/brs/api.ts`.

i18n: check `src/i18n/locale.ts` before adding user-facing strings (Portuguese-first).
