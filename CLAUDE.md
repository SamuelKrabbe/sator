# CLAUDE.md

> **TEMPORARY — erase this block once absorbed into a session.** The
> brand-standards/PMS-remodel plan (`docs/superpowers/plans/2026-07-26-brand-standards.md`)
> is being executed task-by-task via `superpowers:subagent-driven-development`,
> paused mid-run on 2026-07-27 for a token-budget checkpoint, on branch `v2`.
>
> **Done, reviewed, committed:** Tasks 1-7 and an unplanned addendum Task 8a
> (a cross-brand standards-listing endpoint the plan didn't anticipate —
> `GET /partner-brands/standards`, staff-only — needed by Task 8's admin
> picker; see the plan-fix notes below). The plan doc
> itself was amended in-place during pre-flight review: migration renumbered
> 00018→00019 (00018 was taken by the just-shipped BRS-restricted-cultivars
> work), `DB_VERSION` step corrected 3→4 to 4→5, a genuine task-ordering bug
> fixed (cultivar-domain PMS stripping moved from Task 5 into Task 1 so
> `go build ./...` doesn't break between tasks — see Task 1's "Ordering
> note" and Task 5's reduced scope in the plan file), and several stale
> line-number references flagged for re-derivation by content instead of
> trusting the plan's own numbers (`pdf.ts`, `CultivarDialog.tsx`).
>
> **Implemented, NOT yet reviewed:** Task 8 (admin standards UI —
> StandardsSection, dialogs, PmsGrid) finished and committed as `ddfa245`
> just as this checkpoint was being written — its task review (the normal
> per-task gate every other task in this plan went through) has not run
> yet. Do that before starting Task 9: generate the review package for
> `2eb68c9..ddfa245` and dispatch a task reviewer per
> `superpowers:subagent-driven-development`'s SKILL.md, same as every
> earlier task. Full resume instructions are in the plan's SDD ledger:
> `.superpowers/sdd/2026-07-26-brand-standards/progress.md` (git-ignored,
> local-only — read it first, it's the source of truth over this note).
>
> **Not started:** Task 9 (drop PMS from cultivar admin UI), Task 10 (app
> standards feature + offline store, `DB_VERSION` there is currently 4 →
> bump to 5, not the plan's stale "3→4"), Task 11 (app calculator/PDF —
> `pdf.ts` has been reshaped by the BRS work, re-locate by content), Task 12
> (end-to-end check), then the final whole-branch review.
>
> Also parked, not yet brainstormed: two feature requests (login analytics
> with IP-geo city + per-brand active-session counts; a mobile
> calculation-comparison UI in `app`) — noted in
> `docs/superpowers/2026-07-27-deferred-feature-requests.md`, deliberately
> deferred until this plan ships. Delete this whole block once the
> brand-standards plan is complete and merged.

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

`app` offline-first: IndexedDB (`src/lib/db`) cache-first render, then background sync from network. `DB_VERSION` bump = new object store.

i18n: check `src/i18n/locale.ts` before adding user-facing strings (Portuguese-first).