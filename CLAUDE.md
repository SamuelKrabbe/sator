# CLAUDE.md

Sator: SPV (Sementes Puras Viáveis) calculator for agri clients. Monorepo, **no
shared package** — `api/` (Go, source of truth for business rules), `app/`
(customer PWA), `admin/` (staff console), `docs/`.

Docs, all English: **`docs/HANDOFF.md`** (whole system, written for someone with
no context), a README per component, **`docs/STATUS.md`** (branch state, open
debt, and the *why* behind the rules below), `docs/COMMENTS.md`. Keep them true
when behaviour changes.

## Hard rules
- Never merge, push, `--force` or commit unasked. `main` is the deploy branch:
  a push to it redeploys the API and both frontends, so ask every time.
- Multiple agents share one working tree: scope every `git add` to exact paths.
  Found a foreign staged file? Report and stop.
- Comments one line, two max — why, not how. No `TODO` in delivered work.
- Run tests red first and check *why* they failed.
- **jsdom green is not evidence** for layers, focus, stacking, portal timing or
  paint order. Chromium via the `playwright-chromium` skill; a real Android
  device for service workers.
- Product text Portuguese, code and docs English. Out of scope unless asked:
  payments, public self-registration, native mobile, multi-tenancy.
- Go is the backend. Spring Boot was abandoned; don't scaffold a replacement.

## Locked, do not relitigate
`/profile` deleted in `app/`, a real page in `admin/`. No shared package — design
tokens and the PWA update path are byte-identical copies behind a CI `diff`.
`app/` uses M3 adaptive navigation (bar → rail → drawer). The account surface is
one shape in both apps; content differs, structure doesn't. No back-compat shims
— there is no released client on a version you must keep serving, so rename and
delete freely. That is not the same as "not deployed": both frontends have been
live on Vercel since at least 2026-08-03 and the API answers on
`api.calculadoraspv.com.br`, so a schema change meets real data.

## Versioning
Root `VERSION` is truth; `./bump-version.sh [major|minor|patch]` copies it down —
never hand-edit subdir copies. API major = route prefix `/api/v{major}` =
breaking, forces a frontend redeploy. Bump when the change lands, not at ship.

## Branches and deploys
Work lands on `development`, then merges to `main`. The two had **unrelated
histories** until 2026-08-28 — `main` was a separate root commit frozen at
`0eb8c4f` — so they were joined once with a merge commit carrying
`development`'s tree and both roots as parents. Plain `git merge` works from here
on; if one ever refuses with *unrelated histories* again, something recreated a
branch rather than branching it.

`api-ci.yml`'s `deploy` job POSTs a Railway redeploy on **every** push to `main`,
`v2` or `development`, and its `serviceId` is hardcoded to `dev-sator-api`. So a
push to `main` redeploys *dev*, on top of whatever Railway's own branch watcher
does for `sator-api`. Change the id, not the branch list, if that ever needs to
follow the branch.

## api/ (Go)
`./run.sh` · `./run.sh migrate` · `go build|vet|test ./...` · `gofmt -l .`.
Config `.env` (copy `example.env`). After editing
`internal/db/{migrations,queries}/` run `sqlc generate`; never hand-edit
`internal/db/sqlc/`.

- `cmd/api/main.go` → `server.InitServer` → `MapHandlers` is the composition
  root. Hand-wired, no DI. Each `internal/<domain>/` is handler/service/model/dto.
- Writes: pgx tx → `sqlc.New(tx)` → write → `CreateEvent` in the same tx →
  commit → `Broadcast`. Never hold a tx across an external HTTP call.
- Two non-interchangeable auth systems (`internal/user/auth` staff,
  `internal/partner_brands/auth`) sharing one JWT secret. `subject_type` +
  `RequireSubjectType` is the entire boundary. A new subject type means editing
  `routes.go`, `handleSessionRefresh` and `handleSessionMe`.
- Domain errors live in `internal/my_errors` and must be added to the
  `HTTPStatus` switch. Frontends branch on `code`, never message text.
- Images (partner/brand/user only) via `internal/image` (R2/MinIO). No public
  URL — `GET /images/{id}/url`. Every upload is normalised to a PNG. SVG is
  sniffed by root tag and rasterized at `maxDim` through `oksvg`, which
  **silently drops `<text>`** — logos with live text must ship as outlines.
- Anything that writes to disk needs its directory created and chowned in the
  `Dockerfile`; the container runs as `appuser` in a root-owned `/app`.
- Changing a brand's `code` revokes that brand's refresh tokens in the same tx.
- **`species_genus` is a trade name, not the binomial's first word.** Never parse
  the binomial — read the field or `GET /cultivars/species`.
- `cultivar_details.growth_form`/`.usage` are stored per locale
  (`*_pt`/`*_en`/`*_es` + `*_source_lang`), DeepL-filled in `localizeDetails`
  *before* `s.db.Begin`. Nil pointer leaves the columns alone; an empty string
  clears them. Both frontends must handle a bare string — an old cached record,
  in Portuguese.
- No fake querier and no tx harness: anything past `s.db.Begin` is testable only
  through the `integration`-tagged `internal/testutil` harness. Unit tests target
  extracted pure functions.

## app/ & admin/ (Vite + React 19 + TS + Chakra 3, pinned `3.36.1`)
`npm run dev|build|lint|test|check:tokens|check:csp|check:sw`. Feature modules
`src/features/<name>/{api,components,context,storage,types}` via a barrel.

- **Typecheck with `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`** or
  `npm run build`. Bare `npx tsc --noEmit` checks nothing and reports success.
  `src/sw.ts` is excluded from that project — it lives on
  `tsconfig.worker.json`, reached only by `tsc -b`.
- **Anything behind `lazy()` must be imported by path and never re-exported from
  a barrel.** Bitten four times: it emits no chunk while still compiling. Verify
  in `dist/assets/`, not by reading source.
- SSE entity strings are maintained separately in backend and frontend and
  typo-mismatch silently. SSE is live-only — an offline client never catches up.
- **A sync query or assertion that races an async write passes locally and fails
  only on CI's slower runner.** Four instances so far: a fetch (`109b9db`), the
  portalled `PageActions` commit, the 5000ms default on a heavy sequence whose
  ten neighbours carry `}, 15000)`, and a `sessionStorage` seed clobbered by
  `useSpvCalculator`'s own persist effect. A green local suite is not evidence;
  ask what write the assertion is racing.
- `app/` is offline-first (IndexedDB, `src/lib/db`). A `DB_VERSION` bump is what
  creates a store. Brand-scoped stores stamp `sessionBrandId` and treat a
  mismatch as a cache miss. **Cached records predate fields added since.**
  Providers above the router must gate their bootstrap on `sessionBrandId`.
- The PWA update path — `src/lib/pwa.ts`, `pwa.test.ts`, `src/sw.ts` — is
  **byte-identical across both apps and CI-diffed**. Edit `app/`'s copy and `cp`
  it across. The worker is hand-written (`injectManifest`) so `SKIP_WAITING`
  binds synchronously; `dist/sw.js` must stay free of `import`/`export`
  (`check:sw`); reload only once the new worker reports `activated`.
- i18n is Portuguese-first and all three of `{pt,en,es}.ts` need every key.
  `app/`'s test `render` does **not** wrap `LanguageProvider`; `admin/`'s does.
  `<html lang>` is set twice — `index.html`'s boot script for the first paint,
  `LanguageProvider` after a switch. The boot screen itself carries **no text**,
  so nothing there needs translating; keep it that way.

### Theme and tokens
Use roles from `theme/semantic.ts`, `textStyle` names and role radii — never
scale steps, `fontSize`, `<Heading size>` or raw px. Spacing is `1·2·3·4·6·8·12`
or `gutter`/`stack`/`section`. `check:tokens` enforces this per app for files in
`scripts/migrated-files.json`; add a file there in the commit that migrates it.

One icon family: **`react-icons/md`** only, guarded by `cross-app-guards-ci.yml`.
Lucide was swapped out in `78afda3`; the guard spent its first fortnight still
naming `lu` and failed every run until 2026-08-28.

Byte-identical and CI-diffed: `theme/{tokens,semantic,springs,theme.test}.ts`.
Per-app on purpose: `recipes.ts`, `density.ts`. Both ramps are OKLCH hue 150 and
`gray` is declared in `tokens.ts`, not inherited. Palette hexes are hand-copied
into each `index.html` boot screen and `CultivarDetails.tsx` — move a ramp, move
those. A manifest's `background_color`/`theme_color`, that app's `--boot-brand`
and its icon PNG background are **one colour** (`#146430` app, `#151A16` admin);
split them and the Android splash shows the icon as a circle again. `--boot-brand`
never follows the theme — Chrome has no per-theme manifest colour — so the boot
markup is a fixed sibling of `#root`, not a child, and `BootHandoff` fades it out
over a theme-aware `body`. Each `vercel.json` pins the boot script by `sha256-`;
`check:csp` prints the replacement. The two boot scripts read different language keys, so the two
hashes differ — never copy one app's across. Boot styles must stay inside
`@layer boot`.

### Overlays, portals and motion
- `motion` parses `borderRadius` as a number every projection frame, so
  `var(--chakra-radii-*)` paints square — `useToken` first
  (`NavigationIndicator.tsx`).
- `size="full"` is not a full-screen dialog: `recipes.ts`'s dialog `base` beats
  the size variant. Set geometry on positioner *and* content
  (`PdfPreviewDialog.tsx`).
- A childless `Dialog.CloseTrigger` renders an empty square. Wrap a real
  `CloseButton` with `asChild`.
- Ark portals dialog content a commit *after* `open` flips. Measure it with a
  state-backed callback ref that **ignores `null`** — Ark recomposes refs every
  render (`useSheetDragDismiss.ts`).
- Drag gestures need `touch-action` on the zone *and* a non-passive `touchmove`.
- Every bottom sheet goes through `components/common/BottomSheet.tsx` — handle,
  header, on-scroll rule, no close button. Two hand-built sheets drifted apart
  immediately; don't build a third. Out is drag, backdrop or Escape, so the
  sheet leaves a tappable strip of backdrop (`SHEET_TOP_GAP`).
- `window.scrollTo` is a **no-op**: the boot stylesheet gives `html, body`
  `height: 100%; overflow: auto`, so the body is the scrolling box. Use
  `scrollPageToTop` in `utils/dom.ts`. `scrollIntoView` is unaffected.
- A dismissable layer opened in the same tick another closes is dismissed before
  it paints.
- `Popover.Trigger asChild` passes id/ref/onClick to its child; a child that
  drops them opens nothing, and a wrapping `<div>` silently kills focus-restore.
- Don't override `positioner: { zIndex: "modal" }` — it leaves the backdrop above
  the panel.

### Bundling
`__vitePreload` needs its own `manualChunks` entry (`vendor-interop`) in
`app/vite.config.ts`. The chakra/zag/emotion grouping is measured —
`git log --grep '^perf(app)'`. A `manualChunks` rule matching a bare
`node_modules/<prefix>` also catches every package sharing that prefix and drags
its whole dep tree into that chunk — anchor the match at the package boundary.

### admin/ specifics
A page does not render its own actions: `usePageHeader(titleKey)` plus
`PageActions` into `PAGE_ACTIONS_SLOT_ID`. Order is search, filter, create, empty
slots omitted. Below `md` they collapse into icon triggers over the 52px header
row. Branch with `useBreakpointValue(..., { ssr: false })` and one early return,
never a CSS `display` toggle. Every select is `components/ui/AppSelect.tsx`.
`boxSizing="content-box"` on anything that also sets `w="full"` adds the
horizontal padding *on top* of 100% — carry a safe-area inset in the height
instead.
