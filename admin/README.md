# Sator Admin

React 19 + TypeScript + Vite + Chakra UI 3. The administrative application:
cultivars, partners and their brands, brand standards, staff users and superuser
roles, plus partner/brand/user logo management.

Repository conventions, standing rules and known traps live in the root
`CLAUDE.md`; branch state and open debt in `docs/STATUS.md`. The whole-system
document — domain rules, auth, events, deployment, runbook — is
`docs/HANDOFF.md`.

## Commands

```sh
npm install
npm run dev           # Vite dev server
npm run build         # tsc -b, then vite build
npm run lint          # eslint
npm test              # vitest run
npm run check:tokens  # design-token guard over scripts/migrated-files.json
npm run check:csp     # CSP pins dist/index.html's inline boot script by hash
npm run preview       # serve the production build
```

CI (`.github/workflows/admin-ci.yml`) runs `check:tokens`, test, build and
`check:csp` — not lint; run that locally.

To typecheck without building, use `./node_modules/.bin/tsc --noEmit -p
tsconfig.app.json`. Plain `npx tsc --noEmit` resolves the solution-style
`tsconfig.json` (`"files": []`) and reports success without checking anything.

## Configuration

Copy `example.env` to `.env`:

| Variable | Meaning |
| --- | --- |
| `VITE_APP_NAME` | PWA name and IndexedDB namespace |
| `VITE_APP_SHORT_NAME` | PWA short name |
| `VITE_API_BASE` | Backend origin; empty string routes through the dev proxy |

The API's major version is appended to build the real base URL
(`/api/v{major}`), read from this app's `VERSION` file, which
`../bump-version.sh` keeps in sync with the root one. Never hand-edit it.

## Structure

```text
src/
├── App.tsx, main.tsx
├── components/    # common/, layout/, ui/ (AppSelect, HeaderActionOverlay, …)
├── constants/
├── features/      # auth, cultivars, events, images, legal,
│                  # partners, standards, users
├── i18n/          # translations/{pt,en,es}.ts — all three need every key
├── lib/           # api client, pwa
├── styles/
├── test/          # vitest setup and render helpers
├── theme/         # tokens, semantic roles, recipes, density, springs
└── utils/
```

Page actions are not rendered by the page: each page calls
`usePageHeader(titleKey)` and portals its controls through `PageActions` into the
header slot (`components/layout/PageHeaderContext.tsx`). Below `md` they collapse
into icon triggers that expand over the header row.

## Notes a maintainer needs

### The header owns page actions

A page calls `usePageHeader(titleKey)` and portals its controls through
`PageActions`; the order is search, filter, create, and empty slots are omitted.
Below `md` they collapse into icon triggers over the 52px header row
(`HeaderActionOverlay.tsx`), which is why the header is `position: relative`. Only
one overlay may be open at a time, and that is a flag on the provider rather than
per-component state — two absolute panels on one row have no defined winner.

Branch on breakpoint with `useBreakpointValue(..., { ssr: false })` and a single
early return, never a CSS `display` toggle: two mounted surfaces stay subscribed
to the same state and each one's `hideOthers()` marks the other `aria-hidden`, so
they hide each other, including whichever was just clicked.

Every select is `components/ui/AppSelect.tsx`. A `NativeSelect` hands Android the
OS picker sheet, which ignores the theme entirely.

### Dialogs

A childless `Dialog.CloseTrigger` renders an empty square — wrap a real
`CloseButton` with `asChild`. `size="full"` does not give a full-screen dialog:
the recipe's base geometry beats the size variant, so set it explicitly on
positioner *and* content. Don't override `positioner: { zIndex: "modal" }`: zag
syncs the backdrop's z-index from the content, and pinning the positioner lower
leaves the backdrop above the panel.

`Popover.Trigger asChild` clones its child and passes id, ref and onClick as
props. A child that drops them opens nothing, and wrapping the button in a `<div>`
makes zag's focus-restore a silent no-op. It also *merges* onClick, so a trigger
carrying its own handler fires open twice.

### Data and events

The three providers (`partners`, `cultivars`, `users`) mount at app root and
bootstrap as soon as the session authenticates — sign-in is a client-side
navigation, so they never remount and need an explicit rerun. Standards and PMS
have no offline cache at all, so live SSE refetching is the only way a grid
catches an edit made elsewhere.

SSE matches `lastEvent.entity` against a literal per provider, and the backend's
broadcast string is maintained separately from the frontend's check. A typo
mismatch fails silently.

### Theme

Roles from `theme/semantic.ts`, `textStyle` names and role radii only — never
hand-picked scale steps, raw font sizes or pixel radii. `check:tokens` enforces
this for files in `scripts/migrated-files.json`; add a file there in the commit
that migrates it. `tokens.ts`, `semantic.ts`, `springs.ts` and `theme.test.ts` are
byte-identical with `app/`'s copies behind a CI diff — copy across, never
hand-edit both.

## Deployment

Vercel (`vercel.json`), against the Go API in `../api`.

`vercel.json`'s `Content-Security-Policy` pins `index.html`'s inline boot script
by `sha256-`, computed from the *built* file — change that script and the
deployed app white-screens until the hash is recomputed. `npm run check:csp`
catches the drift and prints the replacement; it needs a `dist/` from a fresh
build. A new external host (analytics, storage, a different API origin) needs its
own `connect-src`/`img-src` entry there too.
