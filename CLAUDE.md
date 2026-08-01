# CLAUDE.md

> **TEMPORARY — erase this block once absorbed into a session.** The
> brand-standards/PMS-remodel plan (`docs/superpowers/plans/2026-07-26-brand-standards.md`)
> is **fully complete on branch `v2`** as of 2026-08-01: all 12 tasks + addenda
> 8a/8b, Task 12's end-to-end QA (found+fixed a `./run up -d` EXIT-trap bug),
> and the final whole-branch review (verdict: ready to merge with fixes — both
> Important findings fixed in `e104ae6`: app's standards IndexedDB cache now
> stamps `sessionBrandId`/treats mismatch as a cache miss per the
> `features/brs/api.ts` precedent, and admin's PmsGrid no longer silently
> deletes a value on an unparseable comma-decimal). One more live bug found by
> Samuel after that (`5b13019`): `app`'s cultivar-list cards had lost their PMS
> display when an earlier task deleted rather than rewired the old hardcoded
> Podium/Golden boxes — now shows one stat box per brand standard. All of the
> above individually task-reviewed clean. `.superpowers/sdd/2026-07-26-brand-standards/`
> (the ledger + every brief/report/review-package) has been deleted per the SDD
> skill's Finish step — git history (`git log v2`) is the record now.
>
> **Known, deliberately non-blocking items carried forward** (none block
> shipping): admin's `PmsGrid` PMS *values* SSE gap from item 4 is now fixed
> (`admin/src/features/standards/components/PmsGrid.tsx` subscribes to
> `useEvents()`/`lastEvent`, refetches on `brand_standards` events). `VERSION`
> is now `3.0.0` (bumped 2026-08-01) — **superseded policy:** version bumps no
> longer wait for merge/ship time; Samuel now bumps as soon as a breaking
> change has actually landed on the branch, independent of `v2`'s merge
> status. This bump matches the brand-standards change's own already-attempted
> `2→3` bump (`ba27738`, reverted same day by `4108889` only because of the
> old batch-at-merge policy) — no second breaking change was found in git
> history to justify `4.0.0`. A handful of Minor
> polish items (dead i18n keys, a `shared_with.join()` duplicated 3×, a new
> `features/auth`↔`features/standards` barrel import cycle — real but
> confirmed non-breaking) recorded in git history, not reproduced here.
>
> Also parked, not yet brainstormed, in
> `docs/superpowers/2026-07-27-deferred-feature-requests.md` (4 items): (1)
> login analytics — IP-geo city + per-brand active-session counts; (2) mobile
> calculation-comparison UI in `app`; (3) small UX asks from Samuel — Standards
> page cards need a clickable affordance, superuser crown icon should be
> tappable on mobile, navbar should cap at 5 items on mobile with the profile
> icon moving into the header (both apps); (4) the PmsGrid live-sync gap above.
>
> **Next step:** `superpowers:finishing-a-development-branch` to decide how
> `v2` gets integrated. Delete this whole block once that's done.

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