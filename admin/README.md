# Sator Admin

React 19 + TypeScript + Vite + Chakra UI 3. The administrative application:
cultivars, partners and their brands, brand standards, staff users and superuser
roles, plus partner/brand/user logo management.

Repository conventions, standing rules and known traps live in the root
`CLAUDE.md`; branch state and open debt in `docs/STATUS.md`.

## Commands

```sh
npm install
npm run dev           # Vite dev server
npm run build         # tsc -b, then vite build
npm run lint          # eslint
npm test              # vitest run
npm run check:tokens  # design-token guard over scripts/migrated-files.json
npm run preview       # serve the production build
```

CI (`.github/workflows/admin-ci.yml`) runs lint, `check:tokens`, test and build.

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

## Deployment

Vercel (`vercel.json`), against the Go API in `../api`.
