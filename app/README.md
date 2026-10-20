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
npm run check:sw      # dist/sw.js is a classic script and handles SKIP_WAITING
npm run preview       # serve the production build
```

`check:csp` and `check:sw` read `dist/`, so they follow a build. CI
(`app-ci.yml`) runs everything above except lint — run that locally.
`cross-app-guards-ci.yml` also diffs what this app shares byte-for-byte with
`admin/`.

To typecheck without building, use `./node_modules/.bin/tsc --noEmit -p
tsconfig.app.json`. Plain `npx tsc --noEmit` resolves the solution-style
`tsconfig.json` (`"files": []`) and reports success without checking anything.
Note that `tsconfig.app.json` **excludes `src/sw.ts`** — the service worker is
checked by `tsconfig.worker.json`, which only `npm run build` (`tsc -b`) reaches.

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
├── assets/        # icon masters; the shipped icons live in public/
├── components/    # shared primitives (common/, layout/, ui/)
├── constants/
├── features/      # auth, brs, calculator, cultivars, events, feedback,
│                  # footer, images, legal, negotiations, partners, standards,
│                  # usage, whatsNew
├── i18n/          # translations/{pt,en,es}.ts — all three need every key
├── lib/           # db (IndexedDB), pdf, pwa (worker registration + update prompt)
├── sw.ts          # the service worker itself, built by injectManifest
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

`src/sw.ts` is the worker; `src/lib/pwa.ts` is the page-side registration. Both,
and `pwa.test.ts`, are **byte-identical with `admin/`'s copies and diffed in CI**
— edit here and `cp` across, never hand-edit both.

**Updates are silent and only happen at the start of a visit.** `main.tsx` calls
`registerServiceWorker()` outside React; if a build is already waiting it takes
over while the boot screen is still up, and if one arrives later it waits for the
next launch, or for a return to the app after at least 30 minutes hidden
(`RESUME_APPLY_AFTER_MS`), which is the next visit on a phone that never closes
it. There is no prompt and no toast: the people using this are mid-visit with a
farmer, a reload under them drops the screen they are showing, and the state of
the service worker is not something they should be asked about. The cost is that
a build can wait out a whole visit, which is the trade we chose.

The worker is hand-written (`strategies: 'injectManifest'`) because Workbox's
`generateSW` attaches its `message` listener inside an async module callback that
a stopped Android worker never reaches, so `SKIP_WAITING` never arrives and the
update button does nothing. Ours attaches it synchronously. Two consequences:
`sw.ts` needs the `WebWorker` lib, which cannot share a program with `DOM`, so it
lives on `tsconfig.worker.json`; and `dist/sw.js` must contain no
`import`/`export`, since `pwa.ts` registers it classic. `check:sw` guards both.

The worker never skips waiting on its own — taking over mid-session swaps the
precache under a page whose lazy chunks resolved to old hashes. `pwa.ts` hands
over and reloads **only once the new worker reports activated**; a timed reload
comes back on the old precache and offers the same update forever.

A lazy chunk can still miss: the handover at startup deletes the old precache while
the old document is on screen, and Vercel answers a missing hash with `index.html`.
`reloadOnStaleChunk` reloads once a session on `vite:preloadError`, onto the build
now installed; `AppErrorBoundary` around `<App />` catches whatever is left, which
before it unmounted the root and left only the page colour.

The worker never routes the SSE stream (`Accept: text/event-stream`). An
`EventSource` request handled by the worker is a fetch event that never ends, and
a waiting worker cannot activate while the old one still has one in flight, so
every update stalled for as long as the app was open.

A worker the phone froze answers no `SKIP_WAITING` at all — not the first and not
a fourth twelve seconds later, both measured on a real device — so activation
waits 4 s and then `discardAndReload()` unregisters and reloads. That costs a
full ~5 MB re-precache and is nonetheless how a frozen app updates. The install
phase keeps its own 15 s, since precaching really can take that long, and a
`sessionStorage` flag caps the whole thing at one reload per session: a worker
that can never activate would otherwise charge that price on every launch.

Sign-out posts `CLEAR_IMAGE_CACHE`, which sweeps the current image cache *and*
the retired names beside it; the worker also drops those on `activate`. A
renamed cache is not pruned by `cleanupOutdatedCaches()`, which only knows about
Workbox's own precaches, so it went on serving private images after logout.

`api-cache` is keyed by URL alone, so it is swept too: `CLEAR_API_CACHE`, posted
by `clearApiCache()` (`src/lib/apiCache.ts`) on every session end and when the
signed-in brand changes (admin: the user). The worker answers it inside
`event.waitUntil`, so a worker that was stopped finishes the delete before it
sleeps again.

**jsdom proves nothing here**; every defect in this code appeared only on a real
Android device. `docs/STATUS.md` records how to drive one over adb + CDP.

### PDF reports

Two page layouts exist, chosen in both PDF dialogs and kept in `localStorage`
(`sator-pdf-layout`): `mobile` (105×187 mm, the default, read on a phone with no
zoom) and `a4` (for printing). `lib/pdf/layout.ts` derives one `PdfLayoutSpec`
from the choice — page, margins, type scale, table widths, header, footer and
watermark caps — and every builder reads it; no size is hard-coded elsewhere. The
phone page follows Material 3: nothing under 10 pt, 1.45 line height, a 2 mm
spacing grid, hairline row dividers instead of zebra fills. Import `layout.ts` by
path from components: the barrel would pull jsPDF out of its lazy chunk.

`lib/pdf` builds them with jsPDF. Two things there are measured, not chosen by
eye. Watermarks are sized by **equal ink area** (2200 mm², capped 120×60 mm)
rather than a fixed height, because a near-square partner mark and a wide
wordmark set to the same height read as two different sizes; each is resampled
to 200 dpi before its alpha is baked in. And the document is built with
`compress: true` — the same one-page report is 3.9 MB without it and 110 KB
with, and these are shared over WhatsApp from rural mobile data.

Alpha is baked into the pixels rather than set as PDF opacity because some
renderers, WhatsApp's preview among them, paint a transparency group as an
opaque block. The watermark stamps the seller partner and the brand, and both logos are fetched from presigned R2 URLs, so
this is the code that depends on the bucket's CORS policy; when that fetch
fails, `chrome.ts` falls back to the bundled logos and only warns. The bytes are
cached per image id in IndexedDB (`features/images/logos.ts`, warmed at sign-in by
`useWarmReportLogos`), so an offline report still carries them. That fetch is `cache:
"no-store"`: R2 sends no `Vary: Origin`, so the header avatar's `<img>` copy of the same URL
sits in the HTTP cache without the CORS header and a cached read fails.

### Sharing a report

Both reports go out with a message to the client: "{cliente}, segue a análise
técnica da recomendação de plantio da cultivar {cultivar} {método}:" followed by
the same summary "Enviar resumo" shares (`buildResultPdfMessage` and
`buildComparisonPdfMessage` in `features/calculator/utils/shareText.ts`). Without a
client name the greeting drops; a comparison of two methods drops the method.
WhatsApp often discards the text attached to a shared file, so `lib/pdf` copies the
message to the clipboard *before* opening the share sheet or saving the file. The
copy is bounded at 1 s and never throws, and the success toast says "Mensagem
copiada" only when it worked.

The result card and the comparison page put "Enviar resumo" (tonal) before the PDF
action (filled) in one row. The PDF trigger reads "Gerar PDF"/"Export PDF"/"Crear
PDF" because the longer labels clipped in a 360px card; measured in Chromium at 360
and 1280px in all three languages.

### The logo plate

The session brand carries `logo_plate` (`'light'` or `'dark'`), and `Header` and
`AccountPanel` paint its logo on the plate it names via `logoPlateBg` in
`utils/logoPlate.ts`. Uploaded artwork is fixed ink, so a brand whose wordmark is
white needs the dark plate; staff choose it in `admin/`, where the contrast is
measured, and this app only reads it. A brand cached before the field existed
carries no value, which reads as `light` — the same plate it was already drawn
on, so no `DB_VERSION` bump was needed.

The watermark takes no plate: it bakes at 9% alpha onto white paper regardless.

### Footer entries

Both footers, the screen's and the report's, draw the footer entries staff order in
`admin/`'s Rodapé page (`GET /footer-entries`, at most four). `FooterEntriesProvider` sits inside the signed-in
layout, shows the IndexedDB copy first and replaces it from the network on mount
and on `footer_entries` events; the store is global, not brand-scoped, and survives
sign-out. Logos go through the report logo cache, so a footer seen online still
draws offline. An empty list, a list never fetched, or one whose logos none could
be had shows the bundled Basso then MHM (`BUNDLED_FOOTER_ITEMS`); while the cache is
still being read the plate stays empty rather than flash that pair.

Each entry carries its own plate. The row keeps one shared plate for dark-ink
artwork; a `dark` entry gets a `logoPlateDark` patch of its own, in the report
inset inside its slot so it cannot reach the text line below.

### Code splitting

Anything behind `lazy()` must be imported by path and must not be re-exported
from its feature barrel. Eager code pulls the barrel, so the split silently emits
no chunk while still compiling. Verify in `dist/assets/`, never by reading source.
`__vitePreload` needs its own `manualChunks` entry in `vite.config.ts` or Rollup
parks it in a vendor chunk and the entry drags that chunk eager.

### Undo, not confirm

Destructive taps in the calculator — clearing the form, removing a comparison,
editing one — act at once and offer "Desfazer" in a 6s toast
(`components/ui/undoToast.ts`). Only one undo toast lives at a time, and a route
change dismisses it: an undo that restores state on a page the user has left would
change something they cannot see. Generating a PDF no longer clears the form.

### The cultivar picker

`CultivarCombobox` replaces the cultivar select: type to filter, accent- and
case-insensitive (`utils/search.ts`), groups kept. Its list mounts only while
open, so a closed picker does not duplicate every cultivar name in the DOM. After
a pick it advances to the next field from `onExitComplete` plus one frame, because
zag refocuses the input one frame after closing and would close a select opened
sooner.

### Reverse calculation

A segmented control above the weight field switches the form between kg/ha and a
plant target (`FormState.quantityMode`, `plantTarget`). In target mode `calculate()`
derives kg/ha through `resolveQuantity` (`utils/spvCalculations.ts`) and the result
leads with "Quantidade necessária". Anything that reads a stored form (the session
form, comparison entries) goes through `normalizeForm`, since snapshots from before
5.16.0 lack both fields and must read as kg/ha mode. Details: `docs/HANDOFF.md` §2.1.

### Negotiations

Each share or download of a PDF, including a reshare from the history, is recorded as a
negotiation (`features/negotiations`, `useRecordNegotiation`); a cancelled share records
nothing. A reshare records the stored client and farm, not the form's. A summary text
("Enviar resumo", and "Compartilhar resumo" in the history) records too, as `format`
`summary` with no client, `shared` or `copied` by what `shareOrCopyText` resolves to. Every send is recorded; the API folds sends of the same content into one quote, so the
app carries no quote id. The record is
queued in a database of its own, `${appName}_outbox` (store `negotiation_queue`), because
a version bump of `_local` or `lib/db` would throw VersionError on a rollback. It is the
one store sign-out leaves alone: each item carries `sessionBrandId` and
`NegotiationSyncProvider` (beside `FeedbackSyncProvider`) uploads it only under that
brand's session, so brand A's record is never credited to B. Flush runs on brand set,
`online`, a return to the foreground and `requestNegotiationFlush()`. A 400 drops the item; a
network error or 5xx keeps it, stops the pass and retries after 5s, 15s, 30s, then every 60s,
since Android fires `online` before the network carries traffic; 401, 403, 408 and 429 keep it; anything queued over 30 days is
pruned. Currency is `BRL` for `pt`, else `USD`.

A PDF with a client or farm name adds a one-line footer notice, `pdf.clientDataNotice`
(`withClientNotice` in `lib/pdf/layout.ts`), telling the client the name is recorded in
Sator; without either name the line is absent. The dialogs show `history.clientDataNotice`.

### Usage ping

`useUsagePing` (`features/usage`, mounted in `Layout`, gated on acceptance of the current legal version) sends
`POST /usage/ping` once per Brasília day per brand, remembered in `usage-ping:{brandId}`. The
device id is a random UUID in `usage-device-id`, kept across sign-out. It is skipped
offline; a failure is dropped and retried on the next mount or resume. The body is only
`device_id`: the server decides the day, so no time zone is sent.

### Novidades and "Novo"

`features/whatsNew`. `changelog.ts` holds the entries per language (product text that only
grows, so not in the dictionaries; every language needs the same item count). The account
sheet has a Novidades pane; opening it writes `whatsNewSeen`. A dot on the avatar and the
row shows while the newest entry is unseen. `useNewBadge('history' | 'plantTarget')` marks a
feature "Novo" until it is used once or 30 days after it was first shown (`newFeatures`).
Both apply only to sellers who predate the feature: `settleFirstRun()` in `main.tsx`, before
the terms gate, marks a brand-new seller's newest entry as seen. Nothing opens by itself.

### Calculation history

Each Calculate writes to a device-only history (`features/history`), shown from the
header on every tab as a bottom sheet (it holds comparisons too, so it is no
calculator-only action). It lives in its own IndexedDB database, `${appName}_local`,
because a `DB_VERSION` bump in `lib/db` would break a rollback: IndexedDB cannot
downgrade. Writes run through one queue in `useHistorySession`, so two quick
Calculates cannot both create an entry.

A session is one run of Calculates on the same calculation: it updates its entry in
place, and a form equal to an open entry moves that entry up instead. A comparison
add, a load or a delivered PDF ends it. A delivered PDF freezes the entry with client
and farm, written from the dialog's snapshot. Frozen and pinned entries are never
rewritten. Retention is 30 unpinned entries and 90 days, pruned inside the read; 10
pins, exempt. Client suggestions (`clientStorage.ts`) keep 50 names for 90 days and
are saved when a PDF is generated. Sign-out clears the whole database.

"Reenviar PDF" rebuilds the report from the stored entry, records nothing, and waits
for the BRS watermark: `usePdfWatermark` reports loading from its first render.

A delivered comparison PDF is recorded in the same list. `HistoryEntry` is a union:
`CalculationHistoryEntry` (`kind` absent on rows written before comparisons were
recorded, so they need no migration) and `ComparisonHistoryEntry` (`kind:
'comparison'`, always frozen, holding both frozen `ComparisonEntry` snapshots).
`ComparisonPage` writes one through `onPdfDelivered` on `ComparisonPdfDialog`, built by
`buildComparisonHistoryEntry`; every delivery makes a new entry. The limits, search,
pins and "Limpar histórico" are shared. `listHistory` drops, and deletes, a comparison
row whose `entries` is not two objects with a `form` and a `result`. The row reads
"A × B" (`comparisonLabels`, so identical names fall back to A/B plus the input that
differs). "Reenviar PDF" goes through `ComparisonPdfDialog`'s `reshare` prop, the same
contract as `GeneratePdfDialog`. Tapping the row opens the pair: `openInComparison`
navigates to `/comparison` with `replace`, and `ComparisonPage` consumes the
`comparisonLoad` router state once (`readComparisonLoad`), with an undo toast only
when it replaced a held entry that is not in the pair.

### Offline indicator

`Header` shows an `MdCloudOff` button only while `useOffline()` holds: the browser
reports offline or the event stream has failed, for 5s. Its tip gives the data age,
the older of the last cultivars and standards syncs (`lib/syncStamps.ts`). Stamps
are written only after a network-to-cache write, belong to one brand, and go with
the session.

### Installing

`features/install/installPrompt.ts` captures `beforeinstallprompt` before React
mounts (`main.tsx` imports it by path) and is deliberately not in `lib/pwa.ts`,
which is shared with `admin/`. The account sheet shows "Instalar aplicativo" while
install is possible and the app is not standalone; on iOS Safari it opens a steps
sheet instead. After the first successful Calculate in a browser tab, one toast
offers the same action (`sator-install-toast-shown` in localStorage, never again).

### Overlays, gestures and motion

Every trap here — `motion` squaring off token radii, Ark portalling dialog
content a commit late, `touch-action` plus non-passive `touchmove` for drag
gestures, layers dismissing each other in one tick — is listed under "Overlays,
portals and motion" in the root `CLAUDE.md`. Read that section before touching a
dialog, drawer, popover or drag surface.

### Theme

Roles from `theme/semantic.ts`, `textStyle` names and role radii only — never
hand-picked scale steps, raw font sizes or pixel radii. `check:tokens` enforces
this for files in `scripts/migrated-files.json`; add a file there in the commit
that migrates it. `tokens.ts`, `semantic.ts`, `springs.ts` and `theme.test.ts` are
byte-identical with `admin/`'s copies behind the same CI diff that guards the PWA
files — copy across, never hand-edit both. `recipes.ts` and `density.ts` are
per-app and deliberately outside it. Icons come from **`react-icons/md` only**,
and `cross-app-guards-ci.yml` rejects any other family. Palette hexes are also
hand-duplicated where nothing can read a token yet: `index.html`'s boot screen
and `exportCultivarSpecsImage.ts`'s share-image canvas.

### i18n

Portuguese-first; all three dictionaries need every key. `src/test/utils.tsx`'s
`render` does **not** wrap in `LanguageProvider` — assertions match Portuguese
only because the default `t` is bound to the pt dictionary.

`<html lang>` is resolved twice: `index.html`'s boot script mirrors
`detectLanguage()` so the first paint is already correct, then `LanguageProvider`
keeps it current. Both must move together if the resolution order changes. The
boot screen deliberately carries **no text** — a string there could only be one
hardcoded language, so the mark and the progress bar carry the whole message and
the block is `aria-hidden`.

## Deployment

Vercel (`vercel.json`), against the Go API in `../api`.

`vercel.json`'s CSP pins `index.html`'s inline boot script by `sha256-` of the
*built* file, so editing that script white-screens the deploy until the hash is
recomputed — `npm run check:csp` catches it and prints the replacement. The two
apps' scripts differ (each reads its own language storage key), so the hashes
differ too; never copy `admin/`'s across. A new external host needs its own
`connect-src`/`img-src` entry there too.
