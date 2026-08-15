# CLAUDE.md

> **Branch status, current program, open debt, parked plans: `docs/STATUS.md`.**
> Read it before touching `app/` or `admin/` layout, theme or navigation, and
> before assuming anything about what has landed. Nothing is pushed to
> `origin/main`; `development` is ahead of its remote. Never merge to `main`
> unasked.
>
> **Locked, do not relitigate:** `/profile` is deleted outright in `app/` and
> stays a real page behind an `AccountPanel` row in `admin/`; design tokens are
> duplicated byte-identical across both apps behind a CI `diff` guard, no shared
> package; `app/` uses M3 adaptive navigation (bar → rail → drawer); the account
> surface is one shape in both apps — identity block, rows pushing to radio
> detail panes, separated sign out, muted legal footer — content differs,
> structure doesn't; Sator has never deployed to production, so delete and
> rename freely, no backward-compat shims or redirects.
>
> **jsdom green is not evidence.** Ten defects and counting appeared only in a
> real browser after every suite passed, nearly all in dismissable-layer, focus,
> stacking, portal-timing or paint-order code. Anything of that shape needs a
> real-browser check — Chromium, via the `playwright-chromium` skill.
> `docs/STATUS.md` lists what is currently owed one.

Sator: platform calc SPV (Sementes Puras Viáveis) for agri clients. Monorepo, 3
independent components (no shared package, conventions parallel only):

- `api/` — Go backend (REST, Postgres/sqlc, JWT). Source of truth for business rules.
- `app/` — customer React app (calculator, cultivar lookup, PDF, offline PWA).
- `admin/` — admin React app (cultivars, partners + brands, users, superuser roles).
- `docs/` — legal docs plus `STATUS.md` and `superpowers/{specs,plans}`.
- `spring-api/` — deliberate scaffold for a possible Go→Spring move. Never propose deleting it.

Domain language Portuguese in product docs; codebase (identifiers/DB/routes) English.

Out of scope unless explicitly asked: payments, public self-registration, native
mobile, multi-tenancy.

## Versioning
Root `VERSION` is source of truth. `./bump-version.sh [major|minor|patch|-major|-minor|-patch]`
copies it to each subdir. Never hand-edit those. API major → route prefix
`/api/v{major}`; frontends read the matching version to build `API_BASE`. Bump
API major = breaking, needs frontend redeploy. Bump as soon as a breaking change
lands, not batched at ship.

## api/ (Go)
`./run.sh` (Podman postgres + `go run`), `./run.sh migrate`, `go build ./...`,
`go vet ./...`, `go test ./...`. Config via `.env` (copy `example.env`). Edit
migrations/queries → `sqlc generate` from `api/`; never hand-edit
`internal/db/sqlc/`.

Entry `cmd/api/main.go` → `server.InitServer` → `MapHandlers`
(`internal/server/routes.go`), the composition root — everything wired manually,
no DI. Each domain (`internal/<domain>/`) follows handler/service/model+mapper/dto
layering. Writes: pgx transaction → sqlc tx-scoped querier → write → insert
`events` row (same tx) → commit → broadcast via SSE (`internal/sse`) only after
the commit succeeds.

Two separate, non-interchangeable auth systems: `internal/user/auth` (staff) and
`internal/partner_brands/auth` (partner-brand), both on shared `internal/auth`.
New subject types need the branching extended in `routes.go`,
`handleSessionRefresh` and `handleSessionMe`.

Domain errors are centralized in `internal/my_errors` and mapped to HTTP status
in the `HTTPStatus` switch — always add new errors there. Error responses also
carry a machine-readable `code`; frontends branch on that, never on message text.

Images (partner/brand/user only, not cultivar) go through `internal/image`
(S3-compatible: Cloudflare R2/MinIO, see `STORAGE_*` in `example.env`),
auto-triggered by the owning domain's service; no public URL, fetch via
`GET /images/{id}/url`.

Cultivar species: `internal/cultivar/species.go` holds the 19 accepted binomials.
**`species_genus` is a trade name, not the binomial's first word** — it diverges
for Urochloa/Brachiaria and Megathyrsus/Panicum, so never parse the binomial to
derive a genus; read the field or `GET /cultivars/species`. Genus and label are
computed at map time via `LookupSpecies`, never stored. `species: ""` normalizes
to `NULL` on both write paths.

## app/ & admin/ (Vite+React 19+TS+Chakra 3, both pinned to Chakra `3.36.1` exactly)
`npm run dev|build|lint|test|check:tokens`. Feature modules
`src/features/<name>/{api,components,context,storage,types}`, imported via the
barrel `index.ts`.

**Typechecking:** `npx tsc --noEmit` inside `app/` or `admin/` resolves the
solution-style `tsconfig.json` (`"files": []` plus references) and prints
"TypeScript: No errors found" **without checking a single file**. Use
`./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`, or `npm run build`,
which runs `tsc -b`.

**One barrel exception, which has bitten four times:** anything behind `lazy()`
or a dynamic `import()` must be imported by path and must NOT be re-exported from
its feature barrel. Eager code imports the barrel, so a re-export leaves the
module in the entry chunk and the split silently emits no chunk — the `lazy()`
still compiles and defers nothing. Verify a split in `dist/assets/`, never by
reading source.

SSE (`features/events`) drives re-sync/notifications by matching
`lastEvent.entity` against a literal per feature provider — **backend broadcast
string and frontend check string are separately maintained literals, easy to
typo-mismatch**. SSE is live-only: a client not connected when the event fires
never sees it, and there is no catch-up on next login unless the backend persists
state to read on reconnect.

`app/` is offline-first: IndexedDB (`src/lib/db`) cache-first render, then
background sync. `DB_VERSION` bump = new object store. Any store holding
brand-scoped data must stamp `sessionBrandId` and treat a mismatch as a
cache-miss, per `features/brs/api.ts`. Cached records predate new fields — handle
absent, not just null. Offline availability comes from the Workbox precache (its
`globPatterns` cover every built asset), **not** from `index.html`'s
`modulepreload` list. Providers mounting above the router (`CultivarsProvider`,
`useStandards`) must gate their bootstrap on `sessionBrandId`, or they fire an
unauthenticated request on `/sign-in` and repeat it when the brand lands.

Both apps register their service worker with `registerType: 'prompt'` and
`injectRegister: null` through their own `src/lib/pwa.ts`, which polls hourly and
on tab focus and raises an update toast. `autoUpdate` + `skipWaiting` needed two
refreshes to show a deploy.

### Theme and tokens
Both ramps are generated in OKLCH at hue 150, and **`gray` is declared in
`tokens.ts`, not inherited from Chakra** (whose default Zinc is hue 286) —
`specs/2026-08-03-palette-revision-design.md`. Palette hexes are hand-duplicated
in two places that paint before any token can be read: the boot screen in each
`index.html`, and `CultivarDetails.tsx`'s share-image canvas. Move a ramp, move
those. **Boot styles must stay inside `@layer boot`** — unlayered CSS outranks
every cascade layer, so as plain rules they beat Chakra's `@layer base` and froze
`body`'s background at load-time `data-boot`. `theme.test.ts` pins it. Use the
semantic roles in `theme/semantic.ts` (`warningContainer`/`onWarningContainer`,
`logoPlate`/`onLogoPlate` and friends) rather than hand-picking raw scale steps —
that is a repeat review finding.

Screens read `textStyle` (`pageTitle`/`sectionTitle`/`cardTitle`/`body`/`bodySm`/
`label`/`metric`) and the role radii `control`/`surface`/`indicator`/
`indicatorLarge`/`sheet` — never `fontSize`, `<Heading size>`, a t-shirt radius
or a raw px one. Spacing comes from `1 · 2 · 3 · 4 · 6 · 8 · 12` or
`gutter`/`stack`/`section`. Each app has its own
`scripts/check-migrated-tokens.mjs` (`npm run check:tokens`, wired into CI),
enforcing that **only for files listed in its own `scripts/migrated-files.json`**
— every screen in both apps is listed since P5c; a repo-wide check is not what
either runs. Add a file to the allowlist in the same commit that migrates it.
Per-app sizes live in `theme/density.ts`; `density.ts` and `recipes.ts` are
deliberately outside the byte-identical guard, which covers `tokens.ts`,
`semantic.ts`, `springs.ts` and `theme.test.ts` (`design-tokens-ci.yml`).

### Dialogs, portals and motion
- **`motion` and `borderRadius`:** motion rewrites `borderRadius` inline on every
  layout-projection frame and parses it as a number, so a `var(--chakra-radii-*)`
  reads as 0 and the element renders square. Resolve the token with `useToken`
  before handing it to a `motion.div` — `NavigationIndicator.tsx` in both apps.
- **`size="full"` does not give you a full-screen dialog.** `theme/recipes.ts`'s
  dialog `base` sets a top inset on the positioner (`pt` 10vh/20vh), 4-unit side
  padding and a height cap (`maxH` `calc(80vh - 2rem)`/`76vh`), and base beats the
  size variant. Set full-bleed geometry explicitly on the positioner *and* the
  content — see `PdfPreviewDialog.tsx`.
- **`Dialog.CloseTrigger` with no child renders an empty square.** Wrap a real
  `CloseButton` with `asChild`. `app/`'s three PDF dialogs do; several `admin/`
  dialogs are still bare.
- **Ark portals dialog content a commit *after* `open` flips**, so an effect keyed
  on `open` finds a `useRef` still null and never runs again. Measure portalled
  content with a state-backed callback ref — `PdfPreviewDialog.tsx`.
- A dismissable layer opening in the same tick another closes gets dismissed
  before it paints — both sit on Ark's stack and the closing surface's outgoing
  focus kills the new one.
- `Popover.Trigger asChild` clones its child and hands id/ref/onClick down as
  props; a child that drops them opens nothing, and wrapping the real button in a
  `<div>` makes zag's focus-restore a silent no-op.
- Don't override `positioner: { zIndex: "modal" }` on a drawer/dialog: since
  Chakra 3.33 zag syncs the backdrop's z-index from the *content*, and the
  override leaves the backdrop above the panel.

### Browser verification
Chromium via `~/.claude/skills/playwright-chromium/SKILL.md`; install browser
builds through the driver's own CLI, never `npx playwright install`, which
deletes other versions' builds. **A Playwright *element* screenshot clips at the
scroll container**, so a half-painted canvas in one is an artifact, not a defect.
To check a generated PDF, dump the bytes and render them with `pdftoppm` rather
than trusting the in-app viewer.

### Bundling
Vite's `__vitePreload` helper needs its own `manualChunks` entry
(`vendor-interop`) in `app/vite.config.ts`, or Rollup parks it in whichever
vendor chunk needs it first and the entry drags that whole chunk eager. The
`@chakra-ui`/`@zag-js`/`@emotion` grouping is measured and worth keeping. Perf
history, including what was measured and rejected: `git log --grep '^perf(app)'`.

### i18n
Portuguese-first. Strings live in `src/i18n/translations/{pt,en,es}.ts` — all
three need the key. `app/src/test/utils.tsx`'s `render` does **not** wrap in
`LanguageProvider` — its assertions match Portuguese only because
`LanguageContext`'s default `t` is bound to the pt dictionary. `admin/`'s harness
does wrap, since P5c.

### admin/ page actions
They do not live in the page: each page calls `usePageHeader(titleKey)` and
portals its controls through `PageActions` into the header's
`PAGE_ACTIONS_SLOT_ID` (`components/layout/PageHeaderContext.tsx`). Below `md`
they collapse to icon triggers that expand over the 52px header row
(`components/ui/HeaderActionOverlay.tsx`), which is why the header is
`position="relative"`. Breakpoint branching there uses
`useBreakpointValue(..., { ssr: false })` with a single early return, never a CSS
`display` toggle — two simultaneously-mounted surfaces mark each other
`aria-hidden` through zag's `hideOthers()`. Page actions are search, filter,
create in that order everywhere, with slots omitted where they have no data.
Every select in `admin/` is `components/ui/AppSelect.tsx`, never `NativeSelect`.

## Working rules
- Never merge to `main`, never push, never `--force`, never commit unasked.
- **Multiple subagents in one working tree:** scope every `git add` to the exact
  paths changed — a broad `git add` sweeps a sibling's staged work into your
  commit. A subagent that finds a foreign file in its own commit reports it and
  stops; cross-component history repair belongs to the coordinator, never the
  implementer. Both halves come from real damage on this branch.
- Run tests red first and check the *reason* they fail. Three P5a tests passed
  against nothing.
- Comments carry the why and the what, never the how; short, and only where the
  code is not self-evident. No `TODO` placeholders in delivered code.
