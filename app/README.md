# Sator — customer app

React 19 + TypeScript + Vite + Chakra UI 3. The application customers use to
calculate **Sementes Puras Viáveis (SPV)**, look cultivars up, compare two
calculations and export PDF reports. It is an offline-first PWA.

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

CI (`.github/workflows/app-ci.yml`) runs `check:tokens`, test, build and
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
├── assets/        # static imports
├── components/    # shared primitives (common/, layout/, ui/)
├── constants/
├── features/      # auth, brs, calculator, cultivars, events,
│                  # feedback, images, legal, partners, standards
├── i18n/          # translations/{pt,en,es}.ts — all three need every key
├── lib/           # db (IndexedDB), pdf, pwa
├── styles/
├── test/          # vitest setup and render helpers
├── theme/         # tokens, semantic roles, recipes, density, springs
└── utils/
```

Each feature module is `{api,components,context,storage,types}` and is imported
through its barrel `index.ts` — except modules behind `lazy()`, which must be
imported by path and must not be re-exported from the barrel, or the code split
silently emits no chunk.

## Notes a maintainer needs

### Offline-first is a constraint, not a feature flag

Screens render from IndexedDB (`src/lib/db`) and reconcile with the network
afterwards. A new object store means bumping `DB_VERSION`, and an old tab holding
a connection open blocks that upgrade — the open path handles `blocked`
explicitly, or every `await openDB()` in the app hangs forever.

Brand-scoped stores stamp the session's brand id and treat a mismatch as a cache
miss. Devices are shared, so one brand must never see another's cached standards,
and logout clears those stores. Cached records also predate any field added
since: handle absent and legacy shapes, not only null.

Providers mounted above the router (`CultivarsProvider`, `useStandards`) must gate
their bootstrap on the session brand id, or they fire unauthenticated on
`/sign-in`, take a 401 and re-run — two round trips per cold start.

### Service worker updates

`registerType: 'prompt'` with `injectRegister: null`, driven from `src/lib/pwa.ts`.
The worker never skips waiting on its own: taking over mid-session swaps the
precache under a page whose lazy chunks already resolved to old hashes. The
prompt hands over and reloads **only once the new worker reports activated** — a
timed reload comes back on the old precache and re-offers the same update
forever. The registration is looked up again at click time, because Android
freezes a backgrounded PWA and the worker captured earlier may be gone.

### Code splitting

Anything behind `lazy()` must be imported by path and must not be re-exported
from its feature barrel. Eager code pulls the barrel, so the split silently emits
no chunk while still compiling. Verify in `dist/assets/`, never by reading source.
`__vitePreload` needs its own `manualChunks` entry in `vite.config.ts` or Rollup
parks it in a vendor chunk and the entry drags that chunk eager.

### Overlays, gestures and motion

- `motion` rewrites `borderRadius` inline every layout-projection frame and parses
  it as a number, so `var(--chakra-radii-*)` reads as 0 and paints square.
  Resolve the token to px first.
- Ark portals dialog content a commit *after* `open` flips, so an effect keyed on
  `open` finds a `useRef` still null. Measure portalled content with a
  state-backed callback ref — and have that ref ignore the `null`, because Ark
  composes a new ref every render.
- Touch gestures the browser may also claim need `touch-action` on the drag zone
  *and* a non-passive `touchmove` listener; React attaches `touchmove` passively.
- A dismissable layer opened in the same tick another closes is dismissed before
  it paints. Defer the open to the closing surface's `onExitComplete`.

### Theme

Roles from `theme/semantic.ts`, `textStyle` names and role radii only — never
hand-picked scale steps, raw font sizes or pixel radii. `check:tokens` enforces
this for files in `scripts/migrated-files.json`; add a file there in the commit
that migrates it. `tokens.ts`, `semantic.ts`, `springs.ts` and `theme.test.ts` are
byte-identical with `admin/`'s copies behind a CI diff — copy across, never
hand-edit both. Palette hexes are also hand-duplicated where nothing can read a
token yet: `index.html`'s boot screen and `CultivarDetails.tsx`'s share-image
canvas.

### i18n

Portuguese-first; all three dictionaries need every key. `src/test/utils.tsx`'s
`render` does **not** wrap in `LanguageProvider` — assertions match Portuguese
only because the default `t` is bound to the pt dictionary.

## Deployment

Vercel (`vercel.json`), against the Go API in `../api`.

`vercel.json`'s `Content-Security-Policy` pins `index.html`'s inline boot script
by `sha256-`, computed from the *built* file — change that script and the
deployed app white-screens until the hash is recomputed. `npm run check:csp`
catches the drift and prints the replacement; it needs a `dist/` from a fresh
build. A new external host (analytics, storage, a different API origin) needs its
own `connect-src`/`img-src` entry there too.
