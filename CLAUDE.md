# CLAUDE.md

Sator: SPV (Sementes Puras Viáveis) calculator for agri clients. Monorepo, **no
shared package** — `api/` (Go, source of truth for business rules), `app/`
(customer PWA), `admin/` (staff console), `reader/` (Pasto Certo page reader for
`api/`), `backup/` (nightly encrypted dump, Railway cron), `docs/`.

Docs are pt-BR: `docs/HANDOFF.md` (whole system), a README per component,
`docs/STATUS.md` (branch state, open debt, the *why* behind these rules),
`docs/COMMENTS.md`. Keep them true when behaviour changes.

## Hard rules
- Never merge, push, `--force` or commit unasked. `main` deploys.
- Agents share one working tree: scope every `git add` to exact paths. A foreign
  staged file means report and stop.
- Comments one line, two max — why, not how. No `TODO` in delivered work.
- Run tests red first and check *why* they failed.
- **jsdom green is not evidence** for layers, focus, stacking, portal timing or
  paint order: use Chromium (`playwright-chromium` skill), and a real Android
  device for service workers (`docs/STATUS.md` has the adb + CDP recipe).
- **No test may reach the network.** Both setups stub `fetch` to a 503; a test
  needing a response stubs its own. Unstubbed, a rejection landing after its file
  finished killed the CI worker — `64 passed (65)`, nothing failing to look at.
- Product text, code comments and docs pt-BR (rules in `docs/COMMENTS.md`);
  identifiers and this file English. Out of scope unless asked:
  payments, public self-registration, native mobile, multi-tenancy.
- Go is the backend. Spring Boot was abandoned; don't scaffold a replacement.

## Locked, do not relitigate
`/profile` deleted in `app/`, a real page in `admin/`. No shared package. `app/`
uses M3 adaptive navigation: bar below md, rail above — three destinations never
filled a 360px drawer, so there is no drawer. The account surface is one shape
in both apps; content differs, structure doesn't. No back-compat shims — no
released client depends on an old shape, so rename and delete freely. That is not
"not deployed": both frontends are live and the API answers on
`api.calculadoraspv.com.br`, so a schema change meets real rows. Brand codes stay
four digits, the owner's decision: a discovered code does not matter.

## Versioning
Root `VERSION` is truth; `./bump-version.sh [major|minor|patch]` copies it down —
never hand-edit subdir copies. API major = route prefix `/api/v{major}` =
breaking, forces a frontend redeploy. Bump when the change lands.

## Branches and deploys
`main` is the mainline and is what work lands on; their two roots were joined by
one merge commit on 2026-08-28, so a merge refusing with *unrelated histories*
again means a branch was recreated rather than branched. `development` is not a
staging branch — it is what `dev-sator-api` deploys, so leaving it behind is what
put dev on 5.0.0 while `main` was on 5.1.11. Fast-forward it after landing work.
CI runs on push to `main` only (Actions minutes are capped): `development` gets
the same SHA, so a second run tested nothing new. There is no Dependabot.

Each `vercel.json`'s `ignoreCommand` diffs **only the head commit** (`HEAD^ HEAD`)
— push app changes with a docs-only commit on top and the build is skipped
silently. Land the deployable commit last.

Each Railway service deploys from its own branch — `sator-api` from `main`,
`dev-sator-api` from `development`, both rooted at `/api` with watch path
`/api/**`. `api-ci.yml` has **no deploy job**: the one it had POSTed a redeploy
with `serviceId` hardcoded to *dev* on every branch, and bypassed both gates
below. Don't add it back.

`sator-api` has **Wait for CI** on, so *any* red workflow on the commit marks its
deploy `SKIPPED` — a failing `app-ci` silently blocks the API. Nothing alarms;
the only trace is a `SKIPPED` deployment record. Combined with the watch path,
an `api/` change that lands on a red commit needs a later `api/` commit, or a
manual *Deploy Latest Commit*, to ever ship.

## api/ (Go)
`./run.sh` · `./run.sh migrate` · `go build|vet|test ./...` · `gofmt -l .`. Config
`.env` (copy `example.env`). After editing `internal/db/{migrations,queries}/` run
`sqlc generate`; never hand-edit `internal/db/sqlc/`.

- `cmd/api/main.go` → `server.InitServer` → `MapHandlers` is the composition
  root. Hand-wired, no DI. Each `internal/<domain>/` is handler/service/model/dto.
- Writes: pgx tx → `sqlc.New(tx)` → write → `CreateEvent` in the same tx →
  commit → `Broadcast`. Never hold a tx across an external HTTP call.
- Two non-interchangeable auth systems (`internal/user/auth` staff,
  `internal/partner_brands/auth`) share one JWT secret; `subject_type` +
  `RequireSubjectType` is the entire boundary. A third means editing `routes.go`,
  `handleSessionRefresh` and `handleSessionMe`. `www.` and `admin.` are one site,
  so a browser sends both sessions: an access token's `aud` is the Origin that
  signed in, and `RequireAuth` takes the cookie issued to the caller.
- **Only a refresh 401 ends an `app/` session**; it signs out on one. A database
  failure on refresh must answer 500, never 401, or a blip signs out every seller.
- Domain errors live in `internal/my_errors` and must be added to the
  `HTTPStatus` switch. Frontends branch on `code`, never message text.
- Images (partner/brand/user only) via `internal/image` (R2/MinIO). No public URL
  — `GET /images/{id}/url`. Uploads normalise to PNG; SVG is rasterized through
  `oksvg`, which **silently drops `<text>`** — logos ship as outlines.
- **Bucket CORS is what lets a browser `fetch` a presigned URL** — the PDF
  watermark does, and so does `admin/`'s logo-contrast sample, so **both** origins
  belong in it. `sync-cors` writes `ALLOWED_ORIGINS` verbatim, GET only,
  overwriting the dashboard; origins match as exact strings and `app/` runs on
  **`www.`**. Miss it and every report silently carries the bundled logos, and the
  logo preview shows no numbers.
- `logo_plate` (`light`/`dark`) on partner and `brands` is the entity's own choice,
  not the theme's: artwork is fixed ink. Validate via `image.ResolveLogoPlate`
  **before** the upload, and carry it in every projection — the `partner_brands/auth`
  DTO is a separate mapper and `app/` reads the session brand through it.
- Anything writing to disk needs its directory chowned in the `Dockerfile` — the
  container runs as `appuser` in a root-owned `/app`.
- `partner_brands` is a *code*: a seller partner selling a `brands` row (the
  product). Changing a code revokes its refresh tokens in the same tx; moving it to
  another brand also broadcasts `brand_standards`, the only entity the app reloads
  standards on. `GET /partners` is staff-only and answers a brand session **403**
  (`staffOrForbidBrand`): a 401 makes an installed app rotate its refresh token on
  every footer load.
- Integration run against the local container: `POSTGRES_SSL=false` (`.env` points
  at the hosted DB), `-p 1`, and no quotes on `POSTGRES_DB`.
- **`species_genus` is a trade name, not the binomial's first word.** Read the
  field or `GET /cultivars/species`; never parse the binomial.
- `cultivar_details` holds published values only — O5 levels (1–5), `numrange`s,
  `uses`, an ordered `sources` list (jsonb, first = primary); no free text, no
  translation. Admin fills it from a Pasto Certo page: `POST /pasto-certo/read` →
  `reader/` (headless Chromium, its own Railway service) → labels mapped in
  `internal/pastocerto`. Only a missing *required* label fails a read; other gaps
  come back per field. The pre-00039 columns and the four pre-00040 `source*`
  columns stay until a cleanup migration drops them.
- No fake querier, no tx harness: past `s.db.Begin` is testable only through the
  `integration`-tagged `internal/testutil` harness; unit tests target extracted
  pure functions.

## app/ & admin/ (Vite + React 19 + TS + Chakra 3, pinned `3.36.1`)
`npm run dev|build|lint|test|check:tokens|check:csp|check:sw`. Feature modules
`src/features/<name>/{api,components,context,storage,types}` via a barrel.

- **Typecheck with `./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`** or
  `npm run build`. Bare `npx tsc --noEmit` checks nothing and reports success.
  `src/sw.ts` sits on `tsconfig.worker.json`, reached only by `tsc -b`.
- **Anything behind `lazy()` must be imported by path, never re-exported from a
  barrel** — it then emits no chunk while still compiling. Bitten four times;
  verify in `dist/assets/`, not in source.
- SSE entity strings are maintained separately backend and frontend and
  typo-mismatch silently; each app keeps its own list in
  `features/events/types/entities.ts`. Subscribe through `useEntitySync` (byte
  identical in both apps, CI-diffed), never a raw `lastEvent` effect: it throttles
  events to one sync per 800ms (leading plus trailing), and it *defers*, never drops.
  `session_revoked`/`session_refresh` stay unthrottled — orders, not changes.
  A sync that replaces a cached list must clear and write in **one** transaction,
  or a concurrent read sees an empty store and the UI shows a brand with nothing.
  A reconnect replays only the newest event per entity since the stored
  `lastEventID`; control frames never replay. `app/`'s stream follows the session
  (`bindSession`): one opened as the last brand carried its revoke into the next.
  `EventSource` sends no header and cannot renew an expired access cookie, so
  `EventsProvider` calls `refreshSession()` before each reconnect and backs off
  3s → 60s; import it **by path** (the auth barrel imports the provider back).
- **A dialog unmounted at a test file's end crashes the worker**: zag's focus trap
  schedules a return-focus timer that then fires against a torn-down `document`,
  and vitest blames whichever file was running. `admin/`'s `test/setup.ts` calls
  `cleanup()` then yields one macrotask, and `app/`'s now does the same.
  Both `setup.ts` files must also shim `ResizeObserver` (plus `scrollTo` and the
  pointer-capture pair): zag's popper drives `@floating-ui`'s `autoUpdate` from a
  rAF that outlives the test. `app/`'s also shims `scrollIntoView`: every
  `NumericField` focus defers one by 300ms, and on CI's slower runner it fired
  mid-file and killed the worker — `app-ci` red on every run 2026-08-15 →
  2026-10-09, `64 passed (65)`, while local runs finished first and stayed green.
- **A sync query or assertion racing an async write passes locally and fails only
  on CI's slower runner** — seven so far (a fetch, a portalled `PageActions` commit
  twice, a 5000ms default on a heavy sequence, a `sessionStorage` seed clobbered
  by a persist effect, an `aria-describedby` read before its text mounts, the
  previous test's IndexedDB cache, wiped by `admin/`'s `setup.ts`; listed in
  `docs/STATUS.md`). Ask what write the assertion races; never add a retry.
- `app/` is offline-first (IndexedDB, `src/lib/db`); a `DB_VERSION` bump is what
  creates a store. Brand-scoped stores stamp `sessionBrandId` and treat a
  mismatch as a cache miss. **Cached records predate fields added since.**
  Providers above the router must gate their bootstrap on `sessionBrandId`.
- The PWA update path — `src/lib/pwa.ts`, `pwa.test.ts`, `src/sw.ts` — is
  **byte-identical across both apps and CI-diffed**: edit `app/`'s copy and `cp`
  it across. Updates are **silent and applied only at startup** (or on a return
  after 30 minutes hidden), from `main.tsx` outside React: no prompt, no toast,
  and never mid-session — the users are selling with the app open. A build that
  installs later takes over on the next launch or long resume. The worker is
  hand-written (`injectManifest`) so `SKIP_WAITING` binds
  synchronously; `dist/sw.js` must stay free of `import`/`export` (`check:sw`);
  reload only once the new worker reports `activated`. A frozen worker answers no
  `SKIP_WAITING` at all (retrying was measured and reverted), so a frozen app
  updates through the unregister fallback — capped at one reload per session by a
  `sessionStorage` flag, or a worker that cannot activate costs one per launch.
  **`EventSource` never goes through the worker**: an endless stream is a fetch
  event that never ends, and `skipWaiting` cannot activate a new worker past one —
  routed, it held every update at `installed` while SSE was open. A
  renamed runtime cache is *not* pruned by `cleanupOutdatedCaches()` — sweep
  retired names on sign-out and `activate`, or they go on serving private images.
- i18n is Portuguese-first; all three of `{pt,en,es}.ts` need every key. `app/`'s
  test `render` does **not** wrap `LanguageProvider`; `admin/`'s does. `<html
  lang>` is set twice — `index.html`'s boot script for first paint,
  `LanguageProvider` after a switch. The boot screen carries **no text**; keep it
  so.

### Theme and tokens
Use roles from `theme/semantic.ts`, `textStyle` names and role radii — never scale
steps, `fontSize`, `<Heading size>` or raw px. Spacing is `1·2·3·4·6·8·12` or
`gutter`/`stack`/`section`. `check:tokens` enforces this per app for files in
`scripts/migrated-files.json`; add a file there in the commit that migrates it.
One icon family: **`react-icons/md`**, guarded by `cross-app-guards-ci.yml`.

Byte-identical and CI-diffed: `theme/{tokens,semantic,springs,theme.test}.ts`.
Per-app on purpose: `recipes.ts`, `density.ts`. Both ramps are OKLCH hue 150 and
`gray` is declared in `tokens.ts`, not inherited. Palette hexes are hand-copied
into each `index.html` boot screen and `exportCultivarSpecsImage.ts` — move a ramp, move
those. A manifest's `background_color`, that app's `--boot-brand` and its icon PNG
background are **one colour** (`#146430` app, `#151A16` admin); split them and
the Android splash shows the icon as a circle again. `theme_color` paints
Android's navigation bar in an installed WebAPK, so both apps keep it `#151A16`. `--boot-brand`
never follows the theme (Chrome has no per-theme manifest colour), so the boot
markup is a fixed sibling of `#root` that `BootHandoff` fades out; its styles stay
in `@layer boot`. Each `vercel.json` pins the boot script by `sha256-`
(`check:csp` prints the replacement) and the two hashes differ — never copy one
app's across.

### Overlays, portals and motion
- `motion` re-parses `borderRadius` as a number every projection frame, so
  `var(--chakra-radii-*)` paints square — `useToken` first.
- `size="full"` is not full-screen: `recipes.ts`'s dialog `base` beats the size
  variant. Set geometry on positioner *and* content.
- A childless `Dialog.CloseTrigger` renders an empty square; wrap a real
  `CloseButton` with `asChild`.
- Ark portals dialog content a commit *after* `open` flips and recomposes refs
  every render: measure with a state-backed callback ref that ignores `null`.
- Drag gestures need `touch-action` on the zone *and* a non-passive `touchmove`.
- Every bottom sheet goes through `components/common/BottomSheet.tsx` — handle,
  header, on-scroll rule, no close button, and a tappable backdrop strip
  (`SHEET_TOP_GAP`), since out is drag, backdrop or Escape. Never hand-roll one.
  Above `md` the same component is a centred dialog instead: no handle, no drag,
  a real close button — a pointer does not flick a sheet shut. Each open sheet
  owns one history entry so back closes it (`useSheetBackDismiss`); a sheet kept
  in the URL passes `historyEntry={false}`, or Escape pops one of two entries. It,
  `useSheetDragDismiss` and `useSheetBackDismiss` are byte-identical in both apps and CI-diffed; the
  account sheet uses `fitContent` + `titleHidden`, a menu rather than a page.
- `window.scrollTo` is a **no-op** — the boot stylesheet makes `body` the
  scrolling box. Use `scrollPageToTop` in `utils/dom.ts`; `scrollIntoView` works.
- A dismissable layer opened in the same tick another closes is dismissed before
  it paints, and a select swallows the first tap aimed at another trigger while
  it is still closing.
- `Popover.Trigger asChild` passes id/ref/onClick down; a child that drops them
  opens nothing, and a wrapping `<div>` silently kills focus-restore. Don't
  override `positioner: { zIndex: "modal" }` — the backdrop lands above the panel.

### PDF reports (`app/src/lib/pdf`)
Watermarks are sized by **equal ink area** (2200mm², capped 120×60mm), not fixed
height — a square mark and a wide wordmark at one height read as two sizes — and
resampled to 200dpi before their alpha is baked into the pixels (PDF opacity
paints as an opaque block in WhatsApp). `compress: true`: 3.9MB → 110KB.

### Bundling
`__vitePreload` needs its own `manualChunks` entry (`vendor-interop`) in
`app/vite.config.ts`; the chakra/zag/emotion grouping is measured
(`git log --grep '^perf(app)'`). A `manualChunks` rule matching a bare
`node_modules/<prefix>` also catches every package sharing that prefix and drags
its dep tree in — anchor the match at the package boundary.

### admin/ specifics
A page names itself with `usePageHeader(titleKey, backTo)` (`backTo` is a record
page's parent list: the back arrow below `lg`) and places its actions with `PageActions`,
ordered search, filter, create (always last), empty slots omitted. From `md`
`PageActions` is a toolbar above the content it sits in, create pushed to the
end, as in Cloud Console; below `md` it portals into `PAGE_ACTIONS_SLOT_ID` and
the controls collapse into icon triggers over the 52px header row. Create is always
`CreateAction`: from `md` the toolbar's labelled button, below it an M3 FAB over the
nav bar, portalled to `body`; `App.tsx` reserves its height. Measure every
width in Chromium, not jsdom. Branch with `useBreakpointValue(..., { ssr: false })` and one early return,
never a CSS `display` toggle. Every select is `components/ui/AppSelect.tsx`.
`boxSizing="content-box"` plus `w="full"` adds the padding *on top* of 100% —
carry a safe-area inset in the height instead. Pages fill the content area and add no
padding — the gutter is `App.tsx`'s; only Legal and Profile cap their width.

The logo ink readout reads pixels on the main thread. Keep it bounded and
allocation-free: sample through `sampleDimensions(..., SAMPLE_MAX_DIM)` (1024,
the box `ProcessLogo` stores) and accumulate totals, never a list per pixel — the
two together were 3.1s and 1.5GB on a raw 5000px upload, which is what froze the
console. **Byte size does not bound pixel count**, and the dialogs measure the
local file *before* the API's cap. Downscale by averaging (`imageSmoothing`
on): point sampling drops a thin wordmark and flips the plate recommendation.
