# CLAUDE.md

> **TEMPORARY — erase this block once absorbed into a session.** Session on
> `development` (2026-08-02) ran `superpowers:subagent-driven-development`
> back to back over 3 plans in `docs/superpowers/plans/`, fresh subagent per
> task, review after each, final whole-branch review per plan.
>
> **Plan 1** (`2026-08-01-comment-cleanup.md`, 3 tasks): complete. Narration
> comments removed from api/, app/, admin/ in favor of rationale-only
> comments. Final review found 2 real findings (a stale comment describing
> the wrong test helper, a dangling reference to a deleted AI-scratch file)
> — both fixed. `.superpowers/sdd/2026-08-01-comment-cleanup/` deleted per
> the SDD skill's Finish step — git history (`git log`) is the record.
>
> **Plan 2** (`2026-08-01-calculation-comparison.md`, 6 tasks): complete.
> Tasks 1-3: select-all-on-focus for numeric inputs, clear the calculator
> form after a successful PDF share/download, profile link moved back into
> `app`'s mobile bottom nav (out of the header). Tasks 4-6: a client-only
> "calculation comparison" feature — users accumulate SPV calculation
> snapshots and compare them on a new `/comparison` tab; state lives in
> `sessionStorage` only, no API/DB change. Final whole-branch review found 1
> Critical (the new `spv-calculator-comparisons` sessionStorage key wasn't
> scrubbed on logout — cross-brand display-name leak, same bug class the
> brand-standards work fixed for IndexedDB) and 2 Important (`ComparisonPage`
> was mounting the full `useSPVCalculator()` hook, duplicating a real
> network+IndexedDB+SSE fetch the codebase documents as single-call-site
> only; comparisons state was per-hook-instance, a latent desync trap for
> any future simultaneous consumer) — all fixed in `a0ec18a`: logout now
> clears the key (regression test added next to the existing analogous
> test), comparison state extracted into its own narrower `useComparisons()`
> hook that `ComparisonPage` calls directly, and the single-call-site
> constraint documented on the new hook. `.superpowers/sdd/2026-08-01-calculation-comparison/`
> deleted per the same Finish step.
>
> **Known, deliberately non-blocking items carried forward** (parked in
> Plan 2's final review, none block shipping): a dead `comparison.navLabel`
> i18n key (the plan itself specified both a translated nav label and a
> hardcoded-Portuguese-label convention — contradictory, the hardcoded
> convention won, key is unused); a tautological `MobileNav.test.tsx`
> assertion (`toHaveLength(NAV_ITEMS.length)` can't fail regardless of nav
> content); `clearComparisons` has no direct test coverage; `ComparisonCard`
> omits `pricePerKg`/`plantationLineSpacing` from its display despite the
> spec naming those as the motivating what-ifs (a plan gap, not an
> implementation defect); `readArrayFromStorage` doesn't validate individual
> array elements, only the container; the comparison empty-state has no
> heading; a toast-fires-unconditionally guard that's unreachable today but
> not co-located with its precondition.
>
> **Plan 3** (`2026-08-01-brs-restricted-sell.md`, 3 tasks, `app/` +
> 1 API endpoint) — **not started, this is the next step.** Hard constraint
> carried from the original session notes: Task 1's `resolveWatermark`
> change is a composition, not a selection — read that task's "Context for
> the implementer" in full before touching it. Task 3 bumps `DB_VERSION`
> 5→6.
>
> **Deliberately parked, do not execute without asking:**
> `docs/superpowers/plans/2026-08-01-cultivar-details-i18n.md` and
> `2026-08-01-login-analytics.md` (plans+specs exist, reviewed, intentionally
> not queued).
>
> Nothing pushed to `origin/main`; `origin/development` has everything
> through `a0ec18a`. Never merge to `main` unasked.
>
> **Next step:** dispatch Plan 3 via `superpowers:subagent-driven-development`
> the same way. Delete this whole block once that's done.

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