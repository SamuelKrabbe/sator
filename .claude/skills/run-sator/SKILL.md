---
name: run-sator
description: How to verify changes and run the Sator monorepo (api/ Go backend, app/ and admin/ React+Vite frontends) locally. Use this whenever you're about to run tests, lint, typecheck, build, or otherwise verify a change in this repo, and whenever you need to launch the dev servers to see something behave or render in a browser. Covers the exact per-component commands (matching this repo's own CI), the root ./run orchestrator (postgres + api + app + admin together), and the safe pattern for browser-driven UI verification on this machine. Always consult this before running go test/npm test/./run by guesswork.
---

# Running and verifying Sator

Three independently-versioned components, no shared package: `api/` (Go), `app/`
(client calculator, React+Vite), `admin/` (staff console, React+Vite). Each has
its own CI workflow under `.github/workflows/` — that's the ground truth this
skill mirrors, so what passes here is what would pass CI.

## Decision: do you need a running server, or just verification?

Most changes (a component tweak, a Go handler, an i18n string) only need the
fast per-component commands below — no postgres, no dev server, no browser.
Reach for the full stack (`./run up`, see further down) only when you
actually need to *see* something: a UI you can't verify from a snapshot test,
a real HTTP round-trip, cross-service behavior.

## Fast verification (no server needed)

### api/ (Go) — mirrors `.github/workflows/api-ci.yml`
```bash
cd api
gofmt -l .          # must print nothing; gofmt -w . to fix
go vet ./...
go test -race ./...
go build ./...
```
`go test ./...` alone is enough for iterating — it's pure unit tests, no DB
required. There's one `//go:build integration` file
(`internal/server/integration_test.go`) excluded by default; it needs a live
postgres (`./run up` first) and isn't part of CI, so don't chase it unless
asked specifically.

If you touched `internal/db/queries/` or `migrations/`, run `sqlc generate`
from `api/` before testing — never hand-edit `internal/db/sqlc/`.

### app/ and admin/ (Vite+React+TS) — mirrors `app-ci.yml` / `admin-ci.yml`
```bash
cd app   # or admin
npm test                    # vitest run
npx tsc -b --noEmit         # fast typecheck; `npm run build` (tsc -b && vite build) is the full CI equivalent
npm run lint                # eslint — not gated in CI but keep it clean
```
Run `npm test` + typecheck on every change; save the full `npm run build`
for right before you'd call the work done, since it's slower.

Never hand-edit generated code; if a test only fails because of a UI text
change you made on purpose, update the assertion — don't loosen it to make
it pass blind.

## Full stack: `./run` (repo root)

`./run` starts postgres (via podman/docker compose), the API (`:8080`), app
dev server (`:5173`), and admin dev server (`:5174`) together. It
auto-creates missing `.env` files from `example.env`, and `up` refuses to
start if there are pending migrations (run `./run migrate` first).

```
./run up -d      # start everything, detached, ports printed on success
./run down       # stop everything — ALWAYS pair with `up`, see below
./run restart
./run logs [api|app|admin]
./run migrate
./run clean      # destructive: wipes containers/volumes/node_modules — don't run unless asked
```

**Always run `./run down` after you're done, in the same turn/task as `up`.**
Port 8080 gets squatted by a leaked API process otherwise, breaking the next
`./run up`. Don't leave services running across turns "in case you need them
again" — bring them up when needed, tear them down when done.

**This sandbox does not reliably keep background processes alive across
separate Bash tool calls.** A server started with `&` in one call can be
dead by the next call, even with `run_in_background: true`. Chain
start → poll-until-ready → do the thing → teardown in **one** Bash
invocation:

```bash
cd /home/samuel/code/sator
(./run up -d -q > /tmp/sator-run.log 2>&1 &)
for i in $(seq 1 60); do curl -sf http://localhost:8080/health >/dev/null 2>&1 && break; sleep 1; done
# ... do the actual verification against :8080 / :5173 / :5174 ...
./run down
```
(check `/tmp/sator-run.log` if the readiness poll times out — usually a
pending migration or a missing `.env` value it couldn't auto-fill)

## Verifying UI in a real browser

This machine has no Chrome — use the `playwright-firefox` skill for the
actual driving mechanics (persistent install, Firefox-only, one-shot script
pattern). Read it for the "how"; this section is the Sator-specific "what
to point it at":

- App: `http://localhost:5173`, Admin: `http://localhost:5174`, both need
  `./run up` (or standalone `npm run dev` in that directory if you don't
  need the API/DB behind it — e.g. pure layout/style checks).
- Real flows (login, cultivar data, PDF generation with real data) need the
  full stack — API + postgres — so use `./run up`.
- If you only need to check how a component *looks* with made-up data and
  don't want to fight login/seed data/API availability: temporarily swap
  the entry point (`app/src/main.tsx` or `admin/src/main.tsx`) to mount just
  the component under test with fixture props, inside whatever providers it
  needs (check the real `main.tsx` for the provider stack — most are safe to
  mount standalone since they degrade gracefully without a backend).
  1. Copy the original `main.tsx` somewhere safe first.
  2. Write the temporary harness, screenshot it.
  3. Restore the **exact** original content before finishing — diff against
     the backup to confirm, don't just eyeball it.
  This is faster than seeding real data through the full auth+API flow when
  the thing you're actually checking is spacing, color, or layout.

## After verifying

If you changed both frontend and backend, or touched anything the two
generic checks above don't cover well (SSE event names, offline/IndexedDB
sync, auth), say so explicitly rather than claiming "tests pass" as if
that's the same as "the feature works." Tests passing and a feature working
are different claims — this repo's own CLAUDE.md says so too.
