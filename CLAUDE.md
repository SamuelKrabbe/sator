# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Sator is a platform for calculating **Sementes Puras Viáveis (SPV)** (viable pure seeds), used by agricultural
clients to size seed usage from cultivar data. The repo is a monorepo with three independent components (no
shared workspace/package — conventions are parallel, code is not shared):

- `api/` — Go backend (REST API, Postgres via sqlc, JWT auth). Source of truth for business rules.
- `app/` — Customer-facing React app (calculator, cultivar lookup, PDF reports, offline-first PWA).
- `admin/` — Admin React app (manage cultivars, brands, partners, users, permissions, logos).
- `docs/` — Legal docs (privacy policy, terms, licenses). Not code.

Domain language is Portuguese in product docs (`README.md`, `plan.md`) but the codebase (identifiers, DB
columns, routes) is English.

Scope guardrails from `plan.md` — do not build these unless explicitly asked: payments, public self-registration,
password recovery, native iOS/Android, multi-tenancy.

## Versioning

A single `VERSION` file at the repo root is the source of truth. `./bump-version.sh [major|minor|patch|-major|-minor|-patch]`
bumps it and copies the result into `api/VERSION`, `admin/VERSION`, `app/VERSION` (each subdir builds/deploys in
isolation on Railway/Vercel and needs its own copy). Never hand-edit the per-directory VERSION files.

The API's major version becomes part of its route prefix (`/api/v{major}`, computed from `appVersion` in
`internal/server/server.go`). Frontends read the same major version out of their own `VITE`-injected version
constant (`app/vite.config.ts` / equivalent in admin) to build `API_BASE`. Bumping the API major version is a
breaking change that requires the frontends to be redeployed with a matching `VITE_API_BASE`/version.

## `api/` — Go backend

### Commands

Run from `api/`:

```bash
./run.sh              # starts Podman postgres (docker-compose.yaml) if needed, then `go run` the server
./run.sh migrate      # run goose migrations only, then exit
go build ./...
go vet ./...
go test ./...          # no test files exist yet; this is the convention to follow when adding them
```

There is no separate lint config for Go beyond `go vet`/`gofmt`.

Config is loaded from `.env` (see `example.env` for every variable) via `godotenv`, falling back to real env vars.
Copy `example.env` to `.env` before running locally.

### Regenerating sqlc code

Schema lives in `internal/db/migrations/*.sql` (goose migrations, sequential `NNNNN_name.sql`), hand-written
queries in `internal/db/queries/*.sql`, generated code in `internal/db/sqlc/` (`sqlc.yaml` at `api/` root).
After editing a migration or a `.sql` query file, regenerate with `sqlc generate` (run from `api/`) — never
hand-edit files under `internal/db/sqlc/`.

### Architecture

Entry point `cmd/api/main.go` dispatches `serve` (default) or `migrate` based on `os.Args[1]`. `serve` connects
to Postgres, then calls `server.InitServer`, which builds a `*Server` (`internal/server/server.go`) and calls
`MapHandlers` (`internal/server/routes.go`) — this is the composition root: every service, handler, and
middleware is constructed and wired here, then routed onto a stdlib `http.ServeMux` (Go 1.22+ method+pattern
routes like `"GET /cultivars/{id}"`). There is no DI framework; wiring is manual and explicit in one file.

Each domain lives in `internal/<domain>/` (e.g. `cultivar`, `user`, `partner`, `partner_brands`, `system`,
`image`, `sse`) with a consistent layering, illustrated by `internal/cultivar/`:

- `handler.go` — HTTP layer: parses request (`helpers.ParseJSON`, `helpers.ParseUUID`), pulls the actor's
  subject ID off request context (`genericauth.GetSubjectIDFromContext`), calls the service, translates errors
  to status codes via `myerrors.HTTPStatus(err)`, writes JSON (`helpers.WriteJSON`/`WriteError`).
- `service.go` — business logic. Every write opens a `pgx` transaction (`s.db.Begin(ctx)`, deferred rollback,
  `sqlc.New(tx)` for a tx-scoped querier), does the write, inserts a row into the `events` table in the *same
  transaction*, commits, then calls `s.e.Broadcast(event)` on the SSE event service. This event-sourcing-lite
  pattern (`internal/sse`) is how the frontends get realtime updates — broadcasting only happens after commit
  succeeds, so a rolled-back transaction never emits an event.
- `model.go` / `mapper.go` — internal domain model and conversions to/from sqlc-generated DB rows.
  `FromDB`/`FromDetailsDB` map DB row → model; `To*Response` map model → API DTO.
  `dto.go` — request/response JSON shapes (validated with `go-playground/validator` tags).

Two independent auth systems exist side by side and are *not* interchangeable: `internal/user/auth` (staff/admin
users) and `internal/partner_brands/auth` (partner-brand logins), each built on the shared generic
`internal/auth` package (`auth.NewAuthService`, JWT issuing/verification, refresh-token rotation, CSRF and CORS
middleware). Session refresh/logout/`me` endpoints in `routes.go` branch on `claims.SubjectType` /
`rt.SubjectType` (`"partner_brand"` vs. default user) to pick which generic auth service to use — when adding a
new subject type, that branching has to be extended in `routes.go`, `handleSessionRefresh`, and
`handleSessionMe`.

Domain errors are centralized in `internal/my_errors` as sentinel `errors.New(...)` values, mapped to HTTP
status codes in one big `switch`/`errors.Is` block (`HTTPStatus`). Always add new domain errors there rather
than returning raw status codes from a handler.

Images (partner/brand/user logos & avatars — cultivar has no image of its own) go through `internal/image`,
backed by an S3-compatible object store (Cloudflare R2 in prod, configured via `STORAGE_*` env vars); creating/
updating a partner, brand, or user automatically triggers upload/delete of the associated image as part of
that domain's service (see comments in `routes.go` — "Automatically triggers Image Upload & Delete"). Uploads
are `multipart/form-data` (file field `logo`/`avatar` alongside the other fields); responses embed a
`*_image_id` FK plus an `ImageSummaryResponse` (`storage_key`/`mime_type`/`width`/`height`/`hash`) — there is no
public URL on the object itself, so displaying an image means calling `GET /images/{id}/url` for a short-lived
presigned download URL (`internal/image/handler.go`).

`internal/system` owns bootstrapping: `systemService.InitializeSystem(ctx)` runs on every server start (in
`MapHandlers`) to ensure a system owner account exists from `OWNER_EMAIL`/`OWNER_PASSWORD` env vars.

## `app/` and `admin/` — React frontends

Both are Vite + React 19 + TypeScript + Chakra UI 3 apps, structurally parallel but independently built —
there is no shared package, so a fix in one's `src/lib` or `src/components` must be ported by hand to the other
if it applies there too.

### Commands (run from `app/` or `admin/`)

```bash
npm run dev        # vite dev server; proxies /api -> http://localhost:8080 (see vite.config.ts)
npm run build       # tsc -b && vite build
npm run lint        # eslint .
npm test            # app only: vitest run (admin has no test script/setup yet)
npx vitest run path/to/file.test.tsx   # single test file (app only)
```

Both `vite.config.ts` files inject `__APP_VERSION__`/`__APP_NAME__` from their own `VERSION` file and `VITE_*`
env vars at build time, and configure a PWA (`vite-plugin-pwa`) with Workbox runtime caching rules (network-first
for `/api`, cache-first for fonts/images, stale-while-revalidate for scripts/styles) so both apps can work
offline.

### Feature-module structure

Code under `src/features/<name>/` groups by subfolder role, not by component: `api/` (fetch wrappers calling
`lib/api`), `components/`, `context/` (a React Context + Provider pair, e.g. `CultivarsContext` +
`CultivarsProvider`), `storage/` (IndexedDB read/write for that entity), `types/`. A feature's `index.ts`
re-exports its public surface; import other features via that barrel (`@/features/cultivars`), not by reaching
into their subfolders.

### Offline-first data flow (`app` especially)

`src/lib/db` wraps a single IndexedDB database (`openDB()`, object stores per entity: `events`, `cultivars`,
`cultivar_details`, `partners`, ...). Domain providers (e.g. `CultivarsProvider`) follow one recurring pattern:

1. On mount, render instantly from whatever is cached in IndexedDB (`getAllCultivars()`), then silently
   fetch from the network and overwrite the cache (`syncDomainToIndexedDB`) — never blocking the UI on network.
2. `features/events` holds an SSE client (`EventsProvider`/`useEvents`) subscribed to the backend's
   `GET /events` endpoint (`internal/sse` on the API side). Its `lastEvent` is watched by every domain provider;
   when an event's `entity` matches that domain, the provider re-syncs IndexedDB from the network and refreshes
   React state — this is how one client's write becomes visible on another client without polling. Note the
   `entity` string a service broadcasts (e.g. `"cultivars"` in `internal/cultivar/service.go`) must match what
   the frontend provider checks for (e.g. `CultivarsProvider` currently checks `"cultivar"`) — these are two
   independently maintained string literals with no shared constant, a common source of silently-missed syncs.
3. Bumping `DB_VERSION` in `src/lib/db/index.ts` is how new object stores get added; IndexedDB migrations are
   just `onupgradeneeded` adding missing stores, there's no rollback path.

When touching a feature's data flow, changes usually need to happen in three places together: the API layer
(`features/<x>/api`), the storage layer (`features/<x>/storage`), and the provider's sync effects — missing one
produces stale-cache bugs that don't show up until a second client/tab is involved.

### i18n

`src/i18n/locale.ts` — check existing usage there before adding new user-facing strings; the product is
Portuguese-first (see the root `README.md`).
