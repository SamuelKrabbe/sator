# Sator Admin

React 19 + TypeScript + Vite + Chakra UI 3. The administrative application:
cultivars, partners, the brands they own, the codes that let a partner sell a
brand (`/codes`), brand standards, staff users and superuser roles, plus partner/brand/user logo management.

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
(`admin-ci.yml`) runs everything above except lint — run that locally.
`cross-app-guards-ci.yml` also diffs what this app shares byte-for-byte with
`app/`.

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
├── components/    # common/, layout/, ui/ (AppSelect, HeaderActionOverlay, …)
├── constants/
├── features/      # auth, cultivars, events, footer, images, legal,
│                  # partners, reports, standards, users
├── i18n/          # translations/{pt,en,es}.ts — all three need every key
├── lib/           # api client, pwa (worker registration + update prompt)
├── sw.ts          # the service worker itself, built by injectManifest
├── styles/
├── test/          # vitest setup and render helpers
├── theme/         # tokens, semantic roles, recipes, density, springs
└── utils/
```

## Notes a maintainer needs

### Page actions: a toolbar from md, the top bar below

A page calls `usePageHeader(titleKey)` and wraps its controls in `PageActions`;
the order is search, filter, create, and empty slots are omitted. From `md` they
render in place as a toolbar above the list they act on, create pushed to the
end, as Cloud Console does: in the header they sat far from what they changed,
and at 768 four of them pushed the title out. Below `md` they portal into the
52px header and collapse into icon triggers (`HeaderActionOverlay.tsx`), which
is why the header is `position: relative`. Only one overlay may be open at a
time, and that is a flag on the provider rather than per-component state — two
absolute panels on one row have no defined winner.

Create is the exception: it is `CreateAction`, which below `md` is an M3 FAB above
the navigation bar instead of an icon in the header, as in Gmail and Drive. A filled
square beside the title outweighed it, and on three pages it had no accessible name.
The FAB is portalled to `body` and `App.tsx` pads the content by its height, so the
last row and the pagination scroll clear of it.

From `lg` the sidebar names the page, so the header's `<h1>` is `srOnly` there:
still the page's first heading for a screen reader, no longer painted. Below `lg`
there is no sidebar and the title is visible, M3's top app bar.

Branch on breakpoint with `useBreakpointValue(..., { ssr: false })` and a single
early return, never a CSS `display` toggle: two mounted surfaces stay subscribed
to the same state and each one's `hideOthers()` marks the other `aria-hidden`, so
they hide each other, including whichever was just clicked.

Every select is `components/ui/AppSelect.tsx`. A `NativeSelect` hands Android the
OS picker sheet, which ignores the theme entirely.

### Lists and record pages

Partners, brands and codes are a table from `md` and a two-line list below it.
A partner or brand row opens its page (`/partners/:id`, `/brands/:id`, as
cultivars open `/cultivars/:id`); a code has no page, so its row opens the code's
access history. Every page fills the content area, as Cloud Console's do — only
the legal pages (reading width) and Profile (a settings column) cap it — and the
gutter is `App.tsx`'s alone; a page adds no padding of its own.

All three record pages use `components/common/recordPage.tsx`: header, Editar
plus ⋮ (`RecordActions`; a pencil icon below `md`), tabs, the Sobre card. The way
up is `BackLink`, an arrow-and-label button from `lg` (a lone breadcrumb link read
as a caption and lost people), shared with the negotiation page; below `lg` it gives
way to the app bar's arrow, which `usePageHeader(titleKey, backTo)` turns on. Tabs live in `?tab=` through
`useTabParam`: none is the overview, and a switch uses `replace`, so Back leaves
the record rather than walking its tabs. List tabs are
`BrandsListContent`/`CodesListContent` with `partnerId` or `brandId` set: that
filter and column are gone, and the page keeps its own title. The add button is
the same filled one everywhere. A brand's Padrões tab is the same
`StandardsSection` the Padrões page shows for one brand. Codes' two filters stack
over the list below `md` rather than sit in the app bar as two identical funnels.
The code form's "Código de teste" switch takes a code out of both reports (a "Teste" chip
marks its row), and deleting such a code says that its negotiations and usage go with it.
A test code's menu offers "Liberar um acesso" instead of its access history, which is not kept;
its row opens the code form. Switches use the M3 recipe in `recipes.ts`.

### Reports

Relatórios › Negociações (`/reports/negotiations`) and its detail page (`/:id`) live in
`features/reports`, lazy and imported by path. A negotiation is a PDF a seller sent or
downloaded, or a plain-text summary (`format: "summary"`) shared or copied (`delivery:
"copied"`, summaries only), not a sale; the page says so and no text says "venda". The API
counts *quotes*, not sends: the same commercial content sent again (a PDF after a summary, a
resend from history) is one negotiation, in the period of its first send. A list row shows
"N envios" when `sends > 1`; the detail header says when it was sent ("Primeiro envio em" for
a resent quote), and only a resent quote lists its sends under "Envios", oldest first. "Uso"
still counts every send. Date range, "Comparar
com" (previous period or the same period last year), filters, dimension, sort and page
are URL search params. The chart is in-house SVG (columns plus the comparison as a line,
a hidden table for assistive tech). Every breakdown row shows the change against the
comparison period and "Última negociação". Client names, the client scorecard, the list,
the CSV export and anonymise (one record, or every record of a client) show only for a
superuser (`userIsSuperuser`); the API enforces the same. BRL and USD totals are separate.
Negotiations arrive on the `negotiations` entity through `useEntitySync`.

Relatórios › Uso (`/reports/usage`, `nav.usage`, also a row in the mobile account panel)
reports the daily usage ping: scorecards, `UsageBreakdownTable` and `InactiveCodesTable`,
open to all staff. The scorecards pick the chart metric through the `sort` URL param and
"PDFs enviados" and "Resumos enviados" (the PDF and summary counts are separate) link to Negociações with the same period. `useUsageReport` makes the
raw-only dimensions (device type, OS) wait for the current range's summary. Past the raw
window the API returns no device counts and monthly granularity; the page says so, and also
notes that a range starting mid-month reads the whole month.

### Dialogs and popovers

The traps — childless `Dialog.CloseTrigger`, `size="full"` losing to the recipe's
base geometry, the `positioner` z-index override, `Popover.Trigger asChild`
dropping cloned props — are listed under "Overlays, portals and motion" in the
root `CLAUDE.md`. One extra that only bites here: `Popover.Trigger` also *merges*
onClick, so a trigger carrying its own handler fires open twice.

Every form dialog goes through `components/common/FormDialog.tsx`; never
hand-roll a `Dialog.Root` around a form. Below `md` it is an M3 full-screen
dialog: a fixed top bar with a close icon, the title and the confirm as a text
button, the body scrolling under it, safe-area insets on every edge, and no
footer. From `md`, and at every width for a one-field form
(`fullScreenBelowMd={false}`: invite, rename), it is a basic dialog with a text
Cancel and one filled confirm, and no close icon. The confirm is a `type="submit"`
button bound by `form=`, so Enter in a single-line field submits from either
layout. `onSubmit` returns `false` when validation fails, and the dialog then
focuses the first `aria-invalid` field. user-event ignores a `form=`-bound
submitter on Enter, so jsdom tests click the confirm; check the Enter path in
Chromium.

The field rules, shared with the auth and profile pages:

- **Optional fields say so in the label** ("Site (opcional)"). Required fields
  carry no asterisk; `FormField`'s `required` only sets `aria-required`.
- **Errors follow Google's timing** (`useFieldErrors`): a field's error shows
  once the field is blurred or the form is submitted, then updates on every
  keystroke. Submit buttons stay enabled, because a failed submit is what
  reveals the errors and moves focus (`useFocusFirstInvalid` on a full page).
  Server answers (a taken name, a failed upload) show at once.
- **Supporting text sits under the field, and its error replaces it.** A
  counter appears only where the API enforces a length: the 4-digit code.
- Logos go through `LogoUploadField`: it holds the type and size check, and its
  picker and clear control are real buttons.
- Below `md`, inputs and the combobox are 48px (`recipes.ts` input `md` size),
  and every radio, switch and checkbox row is at least 48px tall.

### The logo preview

Clicking a card's logo plate opens `components/common/LogoPreviewDialog.tsx`. It
shows the logo large on the plate the entity actually uses, beside the PDF
watermark at its real 9% alpha. Each preview names its destination by the
configured app name — `__CLIENT_APP_NAME__` (a define, defaulting to `Sator`,
since there is no shared package to read the customer app's own
`VITE_APP_NAME` from) and `__APP_NAME__` — never the folder names `app` and
`admin`, which are ours and not the staff's.

`utils/logoPlate.ts` holds the pure half: `contrastRatio`, and `analyseInk`,
which splits the artwork's non-transparent pixels into a dark and a light
population and scores each candidate plate by its **worst** population, since a
plate that serves one half and kills the other is the defect this exists to
catch. It also reports `hasTransparency`, which prints as one line rather than a
checkerboard preview: the dark plate already shows a baked-in white box, so the
missing part was the explanation, not another picture.

The dialog is two panes above `md` and one column below. The plate picker rides
in the first pane, under the preview it repaints, so the phone layout does not
put a second preview between the art and its control.

The preview and the picker are one shared pair — `LogoPlateField` and
`LogoInkReadout` in `components/common/logoArtwork.tsx`, over `useLogoFacts` in
`logoInk.ts` — used by this panel and by both upload forms
(`PartnerDialog`, `BrandFormDialog`), so a change lands in all three. In the
forms it hangs off the newly chosen `File`'s object URL, which is same-origin: the
enlarged artwork **and** its contrast numbers work there with no bucket CORS
involved, which is why the plate is decided at upload time and not only afterwards.
It renders only once there is artwork to look at.

The sample is taken from a second `Image` with `crossOrigin`, never the one on
screen: a bucket whose CORS policy omits this origin must cost the numbers, not
the preview. Both failures — a blocked load and a tainted canvas — warn and
degrade to no measurement.

The plate is chosen here and nowhere else. A radio in the create form would be a
guess: at create time the file has not been uploaded, so there is nothing to look
at.

### Data and events

The three providers (`partners`, `cultivars`, `users`; `partners` also holds
brands and codes, loaded as separate entities) mount at app root and
bootstrap as soon as the session authenticates — sign-in is a client-side
navigation, so they never remount and need an explicit rerun. Standards and PMS
have no offline cache at all, so live SSE refetching is the only way a grid
catches an edit made elsewhere.

Footer entries are not a provider: only `/footer` (Rodapé) reads them, so `useFooterEntries`
fetches on mount and refetches on `footer_entries` events. A reorder is optimistic and sends
every id (`PUT /footer-entries/order`); a refusal restores the old order and refetches,
since `footer_order_mismatch` means the list changed elsewhere. Below `sm` the
up/down arrows move into the row's menu — beside it they left a 360px row about
80px for the name.

SSE matches `lastEvent.entity` against a literal per provider, and the backend's
broadcast string is maintained separately from the frontend's check. A typo
mismatch fails silently.

The stream also dies whenever the access cookie expires: `EventSource` sends no
header and cannot renew one. `EventsProvider` calls `refreshSession()` before
each reconnect and backs off 3s → 60s, resetting on `open`. Without the refresh
it retried into a `401` every three seconds indefinitely — seen ninety times in
one production log.

### Export and import of cultivar details

Dev and prod hold different UUIDs, so the cultivar catalogue travels as a file and
cultivars are matched by `name` (trimmed, case-insensitive, Unicode NFC). The
Cultivares list has an overflow menu before Criar: "Exportar cultivares" writes
every cultivar, sorted by name, "Importar cultivares" reads a file back through a
reviewed plan. A record page's menu has the same pair for one cultivar.

The file is one JSON envelope for both flows, so a file from either works in
either place:
`{ "format": "sator-cultivar-details", "version": 2, "exported_at": ISO, "cultivars": [{ "name", "is_brs", "species" | null, "details": CultivarDetailsRequest | null }] }`.
`species` is the API's species value, never a genus derived from the binomial.
Version 2 (5.33.0) carries `details.sources`, an ordered list of `{ type, title,
url, checked_on }`; this screen reads version 2 only. `sources` is one field: a
file that has it replaces the whole list, one that omits it keeps the stored list.
The shape and the plan live in `features/cultivars/types/detailsFile.ts`, the
sequential writer in `detailsImport.ts`.

List import never writes before the dialog is confirmed. The dialog lists new
cultivars (each with a checkbox, ticked by default), identity changes
(`is_brs` and `species`, old to new), details written for the first time versus
replaced, a count of unchanged ones, and invalid entries with the reason; invalid
entries are skipped. A new name that differs from an existing one only by accents
is flagged "parece ser X" and starts unticked. A key the file omits keeps the
stored value; only a field the file carries as null clears it. A file holds at
most 1000 entries, so the review can list each one. Nothing is ever deleted or renamed. Writes
run one at a time and failures are reported per name; a cultivar whose creation
fails gets no details. Re-running a file is idempotent: the plan is built from the
server's current state, so a second run reports everything unchanged.

Record-page import is details-only and never touches the open cultivar's name,
`is_brs` or `species`. It takes the entry with this cultivar's name; if the file has
exactly one entry under another name it uses that one and the dialog says "Detalhes
de X"; with several entries and none matching it refuses. The file's values open
the usual "Editar detalhes" dialog, each changed field marked "Do arquivo" like the
Pasto Certo fill marks its own, and nothing is saved until Salvar. A field the file
lacks keeps the record's value.

### Service worker updates

This app is a PWA too, and its update path is **the same implementation as
`app/`'s**: `src/sw.ts`, `src/lib/pwa.ts` and `pwa.test.ts` are byte-identical
across both apps and diffed in CI. Edit `app/`'s copy and `cp` it here — this app
once ran a stale fork whose update button did nothing at all, on every device.
That button is gone: updates are silent and applied only at the start of a visit,
from `main.tsx`.
`app/README.md`'s service-worker section explains the rest and applies verbatim.
Precaching no chunks makes a stale `lazy()` import likelier here, not rarer: any
deploy removes the open tab's hashes. `AppErrorBoundary` is a per-app copy of
`app/`'s, outside the CI diff.

Per-app is the precache list in `vite.config.ts`: `admin/` precaches only
`index.html` plus icons, enough to install and serve the SPA navigation fallback.
It is **not** offline-capable. It does share `app/`'s runtime-caching rules, as a
consequence of the shared worker rather than a requirement of its own.

### Theme

Roles from `theme/semantic.ts`, `textStyle` names and role radii only — never
hand-picked scale steps, raw font sizes or pixel radii. `check:tokens` enforces
this for files in `scripts/migrated-files.json`; add a file there in the commit
that migrates it. `tokens.ts`, `semantic.ts`, `springs.ts` and `theme.test.ts` are
byte-identical with `app/`'s copies behind the same CI diff that guards the PWA
files — copy across, never hand-edit both. `recipes.ts` and `density.ts` are
per-app and deliberately outside it. Icons come from **`react-icons/md` only**,
and `cross-app-guards-ci.yml` rejects any other family.

## Deployment

Vercel (`vercel.json`), against the Go API in `../api`.

`vercel.json`'s CSP pins `index.html`'s inline boot script by `sha256-` of the
*built* file, so editing that script white-screens the deploy until the hash is
recomputed — `npm run check:csp` catches it and prints the replacement. The two
apps' scripts differ (each reads its own language storage key), so the hashes
differ too; never copy `app/`'s across. A new external host needs its own
`connect-src`/`img-src` entry there too.
