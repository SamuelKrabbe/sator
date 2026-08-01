# CLAUDE.md

> **TEMPORARY — erase this block once absorbed into a session.** The
> brand-standards/PMS-remodel plan (`docs/superpowers/plans/2026-07-26-brand-standards.md`)
> was executed task-by-task via `superpowers:subagent-driven-development`,
> on branch `v2`. As of 2026-08-01: **all 12 tasks, plus addenda 8a and 8b,
> are done, reviewed, and committed.** Only the final whole-branch review
> remains before this plan can ship.
>
> **Task 12 (end-to-end check), commit `870a635`:** ran the full manual QA
> flow across admin + app per its brief. Found and fixed one real infra bug:
> `./run up -d`'s detach path never called `wait`, so the global `EXIT` trap
> fired on script exit and killed the just-backgrounded services within
> ~10s — fixed with `trap - EXIT` in the detach branch. All manual flows
> passed: admin standard/PMS CRUD, sharing + reciprocal badges, rename +
> "make independent" divergence; app standard dropdown (real brand names,
> no more Podium/Golden), empty/editable PMS for an unrecorded cultivar,
> PDF generation with the real standard name. SSE was verified explicitly
> per surface, not folded into "tests pass": app calculator dropdown —
> live, pass; admin Standards list — live, pass; **admin PmsGrid values —
> NOT live**, no `useEvents()` subscription, requires closing/reopening the
> dialog to see another session's edit. This is a real, non-blocking gap
> (no brief ever mandated it), parked as item 4 in
> `docs/superpowers/2026-07-27-deferred-feature-requests.md`. Offline/
> IndexedDB cache-first render also verified (`DB_VERSION` 5 confirmed
> live). Full test/build/lint clean across `api`, `admin`, `app`. Full
> detail: `.superpowers/sdd/2026-07-26-brand-standards/task-12-report.md`
> (git-ignored, local-only).
>
> **This checkpoint block was itself stale until now — that's why it
> changed twice.** Task 12's own review caught it: commit `870a635` had
> rewritten this block to say Task 8b was "in flight, uncommitted" with a
> live background agent, and that Tasks 9-12 were "not started" — but by
> that commit, Tasks 8b/9/10/11 were already committed at its base
> (`dbbeeff`), and that commit *was* Task 12's own completion. The review
> also flagged that `870a635` carried these doc rewrites (CLAUDE.md/plan.md/
> spec.md) undisclosed in `task-12-report.md`, against a brief that said
> "Files: none" — disclosed now via an addendum to that report. Plan.md and
> spec.md's own Task 8b content was checked against that same standard and
> found accurate (real addendum, not stale) — left untouched.
>
> **Next and only remaining step:** the final whole-branch review per
> `superpowers:subagent-driven-development`'s own closing step, then
> `superpowers:finishing-a-development-branch`. The SDD ledger
> (`.superpowers/sdd/2026-07-26-brand-standards/progress.md`, git-ignored,
> local-only) remains the source of truth over this note if the two ever
> disagree.
>
> Parked, not yet brainstormed, in
> `docs/superpowers/2026-07-27-deferred-feature-requests.md` (4 items):
> (1) login analytics — IP-geo city + per-brand active-session counts;
> (2) mobile calculation-comparison UI in `app`; both deferred pre-Task-12.
> Added during Task 12 QA: (3) small UX asks from Samuel — Standards page
> cards need a clickable affordance, superuser crown icon should be
> tappable on mobile, navbar should cap at 5 items on mobile with the
> profile icon moving into the header (both apps); (4) the PmsGrid
> live-sync gap above. All deliberately deferred until this plan ships.
> Delete this whole block once the brand-standards plan is complete and
> merged.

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