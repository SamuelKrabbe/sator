# Branch status and open debt

**How to read this file.** `CLAUDE.md` carries the rules; this carries the
narrative behind them and the record of what is unfinished. Nobody needs to read
it end to end — the section below is the whole of what is currently open, and
everything after it is history you can search when a rule stops making sense.
Check `git status` and `git log` rather than trusting a hash recorded here.

## Open right now

- **5.30.0: cultivar details remodel**, on `development` (not on `main`), per
  `docs/superpowers/specs/2026-10-19-cultivar-details-remodel-design.md`.
  - **Landed:** migration `00039` (new columns, old rows archived
    whole, old columns kept), the details API on the new shape, DeepL and the
    backfill deleted, `reader/`, `POST /pasto-certo/read`. The reader was run
    against the live site, and the mapper over all 46 cultivars in Pasto Certo's
    catalogue: no failed read, three values `unrecognised` (Guatã's gain is a
    sentence; Sarandi and Planaltina give a mean with the range in brackets).
  - **Decisions revised at build time:** the spec failed a read on any missing
    label; most labels are absent for many cultivars (spittlebug on 23 of 46,
    shade on 27), so only Cultivar and fertility are required, and other gaps come
    back per field. Pasto Certo has no growth-cycle label, so staff enter it.
    Favorável/Intermediário/Desfavorável read as 5/3/1, since the site mixes them
    with Alta/Baixa on one variable; "muito" clamps to the ends; Ensilagem "Sim
    (pré-secado)" counts as silage; "Sementes e mudas" counts as seed.
  - **Admin, landed:** the record page shows read-only grouped cards and one
    "Editar detalhes" `FormDialog` (`wide`) that saves the whole record. A group
    tied to a use folds while that use is unticked and the group is empty.
    "Preencher pelo Pasto Certo" renders from `lg` only. It fills what the page
    has, clears what the page lacks or garbles (the record is then cited to
    Pasto Certo), and marks each filled field "Do Pasto Certo" until edited.
  - **App, landed:** the cultivar sheet reads use chips and cycle, "Onde vai bem",
    one block per ticked use, Plantio, then the source line (also in the PNG
    export; the bundled Embrapa/Unipasto logos are deleted) and a link to the full
    Pasto Certo record. Seedling cultivars show a note instead of Calcular. In
    target mode the calculator offers the source's plant target as tap-to-apply
    chips (per linear metre when inline), never pre-filled; the result shows kg
    SPV/ha beside the source's seeding rate. The comparison gains a Cultivares
    section when the two cultivars differ, and the single-result PDF a "Sobre a
    cultivar" block plus the source line, read from the cache at build time so a
    reshare carries it too. A full profile no longer fits the A4 one-pager's spare
    21mm, so A4 flows to a second page, as the phone layout always did.
  - **Not done on purpose:** the calculator itself does not refuse a seedling
    cultivar, and the comparison PDF has no Cultivares block.
  - **Owner:** the reader Railway service exists (root `/reader`, branch
    `development`, private network) and `dev-sator-api` has `READER_URL` and
    `READER_TOKEN`. Before the `main` merge, `sator-api` needs both too. The
    `DEEPL_*` and `TRANSLATION_TIMEOUT` variables can go from dev once a fill
    works there, and from prod once 5.30 runs on `main`. The privacy policies still
    name DeepL as a processor; that text needs the owner's call.
  - **Deploy gate:** `reader-ci.yml` is a workflow on the commit, so a red reader
    run marks `sator-api`'s deploy `SKIPPED` like any other.
  - **Later:** a cleanup migration drops the pre-00039 columns.
- **Accessibility pass, 2026-10-20 (5.31.0).** Measured in Chromium with axe
  at 390px and at 200% text, both apps, against a local stack.
  - **Back closes sheets.** Every `BottomSheet` pushes one history entry while
    open (`useSheetBackDismiss`, byte-identical and CI-diffed); back closes the
    top sheet only, and closing another way pops the entry unless a navigation
    sits above it. The history and account sheets live in the URL already, so
    they pass `historyEntry={false}`: two entries made Escape pop only one and
    left `?history=1` open. Proved in Chromium only; Android's gesture is owed
    on a device.
  - **The SPV result is announced** through a `role="status"` region, cleared
    before each run so an identical result is spoken again. Each page has a
    `main` and an `h1` (SR-only in `app/`'s shell).
  - **Touch targets reach 48px in `app/`**; footer links measure 32 but their
    `_before` hit area is 48. `admin/` keeps Chakra's 36–44px sizes, above
    WCAG 2.5.8's 24px; its recipes were left alone on purpose.
  - **200% text no longer widens the page.** The segment group recipe sets
    `min-width: max-content` on its root and pushed `body` to 531px at 390;
    `minW={0}` fixes it. Grids and rows that held long text now wrap or use
    `minmax(0, 1fr)`. Nav labels truncate rather than wrap. `body` is the
    scrolling box, so check `document.body.scrollWidth`, not the root's.
  - **axe leftovers:** one `target-size` on the result, a scroll artefact where
    the fixed nav covers a button.
- **Audit fixes, 2026-10-20 (5.31.0).** A review of 5.14.0 to 5.30.0 found 16
  defects; each fix has a test seen red first.
  - **Auth:** a refresh deletes the presented token only after minting its
    replacement, so a database blip no longer burns the client's token; a brand
    refresh that fails its active check on a database error answers 500, not 403,
    and still sets the rotated cookie.
  - **SQL:** the usage upsert waits out a code rename in flight (`FOR KEY SHARE`)
    instead of committing the old code text, the per-state usage split no longer
    double-counts a code that changed brand mid-month, a negotiation with no code
    row groups by its code text, and anonymizing a client counts quotes, not rows.
    Integration tests cover each.
  - **Pasto Certo:** negatives only where a value can be negative (daily gain), a
    year-round protein label as fallback, and an open season keeps the range open.
    Range bounds of `NaN` or `Infinity` are refused.
  - **Reader egress:** CDP's Fetch domain never pauses WebSocket handshakes, so a
    page could reach the private network over `ws://`. Each read now runs an
    in-process forward proxy that resolves, vets and dials the vetted IP; Chromium
    sends everything through it, loopback and WebRTC included. Checked in a real
    Chromium (`chromium_e2e` tag); a live Pasto Certo read through the proxy is
    still owed on Railway.
  - **app/:** an uncoded 4xx (a route the API lacks, a proxy page) no longer
    deletes a queued negotiation or feedback item; a share that fell back to a
    download is recorded as downloaded; the offline icon stays up across SSE
    retries; "Dados atualizados em" uses the response's `Date` (the API now
    exposes it over CORS), so a cached answer shows its real age; sign-out clears
    `api-cache` from the page too, for a page no worker controls.
  - **admin/:** a partner's website is trimmed; an unreadable range value
    (`1e3`, `1,5-2`) gets a field error instead of a failed save.
  - **Left:** `PartnerDialog` sends name and description untrimmed. Admin CI's
    "reactivates in one tap" failed once on 5.30.0 (`Unable to find role="menuitem"
    and name "Ativar"`) and passed on rerun; the DOM dump was truncated, so no cause.
- **5.33.0: several sources per cultivar.** `cultivar_details.sources` is an
  ordered jsonb list (first = primary, at most 10); `00040` backfills each record's
  single source as a list of one and keeps the four `source*` columns for a
  Railway rollback, to be dropped by a later cleanup migration. A rolled-back
  5.32 image reads those columns as they stood at upgrade, and its edits are
  lost to 5.33 (the backfill ran once); a rollback that will take edits runs
  `goose down` first, which copies each first source back, so the roll-forward
  re-backfills.
  - **Admin:** the edit dialog lists sources with move up/down and remove; a new
    record starts with one Embrapa source checked today. The Pasto Certo fill puts
    its page first and drops an older Pasto Certo link and blank entries. Errors
    and touched state are keyed by position, so after a move one can sit on a
    neighbour until fixed. The export file is version 2; a version 1 file from
    5.32 is refused, so re-export.
  - **App:** one source keeps the old line; several read "Fontes: A (10/2026); B"
    in the sheet, PNG, PDF and comparison, every source listed rather than "+N",
    since the PDF wraps. The sheet links each distinct http(s) link. An installed
    5.32 build reads no `source*` field from the API, so it shows no source line
    until it updates; it does not break, hence minor, not `/api/v6`.
  - **Owed:** re-enter Aruana's seven reference links once this is deployed.
- **5.33.1: system bar and admin toasts.** On an installed WebAPK, Chrome
  paints Android's navigation bar from the manifest's `theme_color` (not page CSS:
  a WebAPK is not drawn edge to edge, so `env(safe-area-inset-bottom)` never
  reaches it); `background_color` paints only the splash. `app/`'s `theme_color`
  and boot `<meta>` are now `#151A16`, as in `admin/`, so the strip under the bar
  is dark instead of brand green; `background_color` stays `#146430`, so the splash
  keeps its flat surface. Existing installs pick it up when Chrome next refreshes
  the WebAPK (checked at launch, about daily). `admin/` toasts moved to the bottom
  as in `app/`: above the bar up to `lg`, and above the create FAB below `md`
  (`body:has([data-create-fab])`). Needs a device look.
- **5.32.0: cultivar details export and import, `admin/` only.** No API change: the
  file is built from and written through the existing cultivar and details routes.
  - **Shape:** one JSON envelope (`sator-cultivar-details`, version 1) for the list
    and the record page, so either file works in either place. `admin/README.md`
    has the format; `types/detailsFile.ts` holds the parse and the plan.
  - **List import** shows a reviewed plan before any write, then writes one
    cultivar at a time and reports failures per name. A key the file omits keeps
    the stored value and only an explicit null clears, matching the record page;
    the first build replaced the whole record and would have wiped every field a
    partial file left out. A file over 1000 entries is refused, since the review
    lists each one.
  - **Record-page import** is details-only and opens the edit dialog with each
    changed field marked "Do arquivo"; nothing saves until Salvar.
  - **Also in this batch:** a range field is judged once focus leaves the pair,
    so typing the minimum no longer flags an unfinished maximum as inverted; a
    pasted link shows its accents (`decodeURI`, which keeps `%2F` and `%26`).
  - **Pasto Certo was down on 2026-10-20**, refusing connections from Railway, a
    local machine and a fetch tool alike (`net::ERR_TUNNEL_CONNECTION_FAILED` in the
    reader). Since 5.32.1 a failed navigation answers `site_unreachable` from the
    reader, `pasto_certo_unreachable` 502 from the API, and admin says "O Pasto
    Certo não respondeu" instead of blaming our reader.
- **5.29.0: resend invite, M3 admin forms, translations, legal `2026-10-19.3`.**
  - **History:** the app's history button shows on every tab, since it holds comparisons too.
  - **Resend invite:** a superuser resends a pending invite from the user's menu
    (`POST /users/{id}/invite`, `user_not_pending` 409). This reissues the token and
    restarts its TTL.
  - **Admin forms:** every form dialog goes through `FormDialog`. Below `md` it is a
    full-screen dialog whose save is a text button in the top bar. From `md` it is a
    basic dialog with Cancel and a filled confirm. Errors show inline and focus the
    first invalid field. Optional fields say "(opcional)".
  - **PMS grid:** same shell, minus the save action, since each value saves on blur. A
    bad value stays put with an inline error, and Escape restores the saved one. pt and
    es show decimal commas.
  - **Row menus:** `CardActions` now runs an item's action after the menu's exit, with
    the trigger focused. Before, 12 of 19 menu-opened dialogs returned focus to `<body>`
    on close.
  - **Translations:** both apps were reviewed for South American pt and es (tú) and
    US English: PLS and TSW, and "Couldn't …" error titles. pt says "Ponto de pureza".
  - **Legal:** both apps were rewritten against the code, so everyone accepts again.
    The owner still has to confirm these:
    - Campo Grande/MS as the forum.
    - 1-year retention for the support mailbox.
    - The reason negotiations are kept for 5 years.
    - That production's `SUPPORT_EMAIL` is the Gmail box.
    - Gmail has no DPA, while Google Workspace has one. The transfer section claims
      no ANPD standard clauses, since nobody has checked the providers' DPAs for them;
      it rests on art. 33 IX and the providers' processing terms.
  - **Code debt the legal review found:** none of this blocks 5.29.
    - The feedback email carries the full access code.
    - `feedback_queue` has no expiry and survives sign-out.
    - Admin sign-ins are not logged. Marco Civil art. 15 needs 6 months of access
      records.
    - `legal_acceptances` is never pruned.
    - `docs/LEGITIMATE_INTEREST_ASSESSMENT.md` predates the art. 7 IX bases and the
      text summaries.
- **5.28.0: a polish pass, both apps.** Closing a surface pops what it pushed: the
  phone sheets (account, history) record their depth in history state, so Android back
  after a close leaves the page instead of reopening it, and a cold load closes with a
  replace. The desktop account popover stays out of history altogether, as an account
  menu does; zag dismisses a quick outside click a frame late, after the link it hit has
  pushed, so its close checks the live `history.state.key` before replacing. Known and
  accepted: back after a panel link or a nav click made with the menu open reopens it.
  The legal Up arrow on a cold load goes home. Admin inputs and checkboxes take the
  `outline` edge from recipes (inline `borderColor="border"` beat them), pickers of
  entities are `AppCombobox`, Users and Standards follow the shared list shape (a
  standard's row opens its PMS grid; the brand filter lives only in the toolbar), empty
  lists split no-data from no-match, deactivating a partner confirms first (it signs its
  sellers out), and below `md` every target is 48px. The app's comparison calls a delta
  under 0.05% a tie. Not verified on a phone: the history changes are Chromium-only.
- **5.27.0: a test code needs an unlock.** A leaked test code was a session no report
  showed. Staff now open one login at a time from the code's menu (ten minutes, one use,
  migration `00038`), and marking a code as a test signs out its devices. Google
  Workspace's "sign in without 2SV for 10 minutes" is the precedent; an emailed one-time
  code was rejected (a second app screen, a mailbox flood from anyone holding the code,
  and an inbox as weaker proof than a staff session). The owner signs in again on each test
  device after marking. `00038` revokes nothing itself: no code was marked when it
  shipped (owner, 2026-10-19), so every test code passes the revoke on marking. Also: a
  nav destination opens at its top (Android's bar resets scroll), the legal pages pin an
  M3 top app bar, and admin's species field is a typeahead (`AppCombobox`).
- **5.26.0: test codes and the document hash.** Staff testing inflated "Uso" (every
  test device is an active device, and "Dias de uso" sums code-days, so two codes open
  on one day count 2). Usage stores no IP, so ignoring IPs could not reach the past and
  breaks under CGNAT; instead a code can be marked as a test (`is_test`, migration
  `00037`), which every report query leaves out at read time, and deleting one deletes
  its report rows (HANDOFF §3.3d). Mark the owner's own codes on the console after
  deploy. Legal acceptances now carry `document_hash`, a build-time sha256 of the
  bundled documents (migration `00036`, HANDOFF §3.5); the documents stay in the
  bundle, since serving them would make the acceptance screen depend on the network.
  The API rejects unknown fields, so until `sator-api` ships, creating a code from the
  console and recording an acceptance answer 400: confirm the API deploy is not
  `SKIPPED`. An old installed `app/` build retries its acceptance each mount and
  records it, with the new build's hash, after its next relaunch.
- **5.24.0: reports count quotes, not sends.** Every send of the same commercial content
  (summary, PDF, history resend) is one negotiation, keyed by the API at receipt (`quote_key`,
  migration `00035`, view `negotiation_quotes`); "Uso" still counts sends. Known limits: the
  identical quote sent to two clients counts once, and every report query scans the whole
  table through the view's window functions, so the `delivered_at` index no longer helps.
  Fine at today's volume; materialise quotes at write time if reports slow down.
- **5.23.0: summaries count as negotiations.** A shared or copied summary text is a
  negotiation with `format` `summary` and no client (migration `00034`); the usage report
  shows "Resumos enviados" beside "PDFs enviados", and the CSV gains a Formato column with
  Portuguese values for Excel. The phone PDF footer shrank from 36mm to 29mm with the client
  notice. The dev phone check of 5.22.4 passed: the offline record arrived without a relaunch.
- **Fixed in 5.22.4, from the dev phone check.** A report could carry the bundled Basso
  mark instead of the brand's logo, online or offline: R2 sends no `Vary: Origin`, the
  header avatar's `<img>` put the presigned URL in Chrome's HTTP cache without the CORS
  header, and the warm-up `fetch` read that copy and failed (reproduced in Chromium on
  dev; `no-store` fixes it). Production had the same race since the avatar showed the
  logo. And an offline negotiation waited for the next launch: the `online` drain failed
  on Android and nothing retried it. It now backs off 5s → 60s and also drains on a
  return to the foreground. The header's offline icon now slides in from the right, and
  its glyph is 24px like the history icon.

- **UX/perf audit batch, 2026-10-19 (F2, F3, F4, F5, F7, F9, F11), `app/` with the
  CI-diffed `sw.ts` copied to `admin/`.** F5: the `events` store holds one record
  (`id: "lastEvent"`, `eventId`), `getLastEventID` prunes the per-event rows older
  builds left, and sign-out clears it; before, the spread event kept a row per id
  and the cursor read back the wrong key, so `lastEventID` was never sent. F11:
  `CLEAR_API_CACHE` (see `app/README.md`). F7: the preview imports
  `pdfjs-dist/legacy/build/pdf.mjs`, whose core-js polyfills cover engines without
  `Map.prototype.getOrInsertComputed` (about +22 kB gzip, lazy chunk). F2: the Area
  history patch is a 500ms trailing debounce (`useSettledCommit`) flushed on
  `visibilitychange`, `pagehide`, unmount and before every history record, freeze
  and end, so the last digits reach the entry they were typed for; blur does not flush. F3: formatters
  cached, row text computed once per list, search deferred, sticky offset in a CSS
  variable instead of state; measured at 6x CPU in Chromium the first open did not
  get faster (the cost is Chakra/zag mounting 30 menus, not formatting), so the
  sheet is still a 430ms long task on open and 240ms on the first keystroke. F4:
  toasts sit at the bottom above the navigation bar (`--toast-bottom`). F9: the
  cultivar picker says "Carregando cultivares..." and the Padrão select is busy
  until the first read settles. Still needing a real Android device: the cache
  sweep on a stopped worker, the preview on an older WebView, an SSE replay after
  a signal drop, and the toast over the real keyboard.
- **Desktop pass for the conference, 2026-08-29 (5.1.11), unseen in a browser
  except where noted.** The account panel was confirmed open at 1920 on the live
  5.1.10 build. Landed after it, verified only locally: the cultivar sheet's
  technical specs sat in the left half of a two-column grid that had one child,
  so the eight rows now split 4/4; `BottomSheet` is a centred 1100px dialog above
  `md` with a close button and no drag (drag-to-dismiss re-proved at 390px with
  real touch events in Chromium, dialog shape at 1920); `ClientDataHeader` sizes
  its two icons and its title off one scale instead of three; the dialog
  positioner's `20vh` top pad stacked on top of `alignItems: center` and parked
  every desktop dialog ~110px below the middle (measured 415–881 in a 1080
  window), now `6`; and `app/` drops the 360px navigation drawer — three
  destinations, so the rail runs from `md` up. Check all five on
  `www.calculadoraspv.com.br` once 5.1.11 deploys.
- **The two desktop defects are fixed but unseen in a browser.** `AccountTrigger`
  now takes props, so `Popover.Trigger asChild` can clone id, ref and onClick
  onto it — it dropped them, which is why the account panel opened below `md`
  (drawer, own wrapper) and never at `md` and up. `BottomSheet` gained
  `contentMaxW`, applied to header *and* body, so the cultivar sheet's title no
  longer sits hard left of a column the rest of the sheet centres. Both are
  jsdom-green only, and jsdom is not evidence for portals or popovers: check
  `www.calculadoraspv.com.br` at full width before the conference.
- **Legal documents are not split per app**, only updated as shared content.
- **The Encarregado is a person, not a role.** Samuel, at
  `suporte.calculadoraspv@gmail.com`, which also stays the general support
  address. The controller block is now filled (ALEXANDRE AULER KRABBE LTDA, CNPJ
  35.340.897/0001-87). Both transfer with the system — whoever takes it over
  takes art. 41 with it, and republishing the policy with the new name is the
  handover step nobody will remember. See the 2026-08-29 entry.
- **Nothing enforces the policy's 5-year cap on acceptance records.**
  `legal_acceptances` has no foreign key and no prune, so a deleted user's or
  code's rows outlive it. See the 2026-10-16 legal entry.
- **The app icon has no vector master.** Everything in `public/` is raster,
  generated and then corrected by hand. That blocks a transparent `favicon.svg`
  for browser tabs, and it is why the seed on the mark is still a plain circle
  rather than the teardrop it should be. See the 2026-08-26 entry.
- **No database backup exists.** The Hobby plan takes no volume snapshots, so
  production's Postgres is the only copy of every partner, code and standard.

## Changed: Actions minutes, 2026-10-30

The account hit its GitHub Actions limit. October had 390 runs, about 1,390
wall-clock minutes, almost all of it this repo. Dependabot was about 11%: its
update jobs plus CI on its PRs. The bulk was the same SHA built twice, since
`main` and `development` are pushed together and every workflow ran on push to
both. Workflows now run on push to `main` only, plus PRs into either branch; a
commit pushed to `development` alone gets no CI. `dependabot.yml` is deleted;
dependency updates are by hand. Repository security alerts are a separate setting
and are unaffected. The dead `v2` trigger is gone too.

## Fixed: Admin CI red on 5.33.2 `development`, 2026-10-30

`CodesList > badges a test code` failed on CI with `Unable to find an element with
the text: Teste`, while the same commit passed on `main`. `fake-indexeddb` outlives
a test, so `PartnersProvider` painted the previous test's cached `4321`, with no
`is_test`, before the codes sync landed. `findByText('4321')` resolved on that stale
row. Reproduced locally by delaying `getAllPartnerBrands` 300ms; the file now clears
the three partner stores in `beforeEach`. The cached `openDB` connection rules out
a global reset in `setup.ts`, and any other file asserting on synced data after a
cached paint has the same exposure.

## Landed: calculator QoL, batch 1 of 4, 2026-10-18 (5.14.0, `development`)

The plan is `docs/superpowers/plans/2026-10-18-app-qol.md`, from the spec next to it.
Batch 1 adds inline form errors that focus the first invalid field, undo in place
of confirms, editing a comparison entry, "Calcular com esta cultivar", a screen
wake lock while the calculator is open, a searchable cultivar picker and sharing a
result as text. The batch lives on `development` and merges into `main` only once
all four batches land. `v5.13.3` is the rollback tag.

The picker's flake under CPU load came from two jsdom-only focus races. zag treats
nothing as focusable without layout, so an open select hands focus back to its own
trigger when the user taps the input. Its `setFinalFocus` frame also closed a
select the advance had opened before that frame. The advance now waits one frame,
and the test closes the method select before it taps. Neither race reproduces in a
browser with layout. Not yet checked in Chromium: the toast above the nav bar, the
picker at 360px with the keyboard up, and the wake lock on a device.

## Landed: calculator QoL, batch 2 of 4, 2026-10-18 (5.15.0, `development`)

Batch 2 adds an offline indicator in the header and two install entry points: an
"Instalar aplicativo" row in the account sheet and one toast after the first
calculation. `SPVCalculator.test.tsx`'s "requires a typed PMS after switching to a
cultivar..." failed under CPU load: the method select's delayed advance landed after
the next cultivar pick and took focus from the standard select it had opened. The
test now waits for that advance before switching.

Offline means `navigator.onLine === false` or a failed event stream, held for 5s
(`useOffline`), so an API deploy's dropped stream shows nothing, and recovery hides
the icon at once. No toast on going offline. The data age is the older of the last
cultivars sync and the last standards sync (`lib/syncStamps.ts`, localStorage,
stamped only after a network-to-cache write, never on a cache read). The stamps carry
the brand id and a mismatch reads as missing; `clearSession` empties them.

Install capture lives in `features/install/installPrompt.ts`, imported by `main.tsx`
before React mounts, and not in `lib/pwa.ts`, which is byte-identical with `admin/`.
Capturing `beforeinstallprompt` with `preventDefault()` also suppresses Chrome
Android's own mini-infobar, so the row and the single toast replace it. The toast's
flag is set when it shows, and an unwritable flag means no toast. iOS Safari has no
install API, so the row opens a steps sheet. The account surface opens that sheet
from `onExitComplete`, the same shape as the support dialog, since a layer opened in
the tick another closes is dismissed before it paints. Not yet checked in Chromium or
on a device: the offline icon and its tip after 5s with DevTools offline, and a
synthetic `beforeinstallprompt` dispatched before load.


## Landed: share message with every PDF, labelled summary button, 2026-10-18 (5.19.0, `development`)

Batch A of the negotiations plan (`docs/superpowers/plans/2026-10-18-negotiations-usage-reports.md`).
Every shared or downloaded PDF carries a client message (greeting, cultivar, method,
then the summary), copied to the clipboard first because WhatsApp drops a file's
caption. The share icon became a labelled "Enviar resumo" button beside the PDF
action, whose label shortened to fit a 360px card (`app/README.md`, "Sharing a
report"). Not yet checked on a device: whether WhatsApp on Android keeps the caption
or only the pasted copy reaches the chat.

Fixed alongside, both reported from the owner's phone: "Limpar formulário" left
every field red, because each field keeps its own `touched` flag and clearing only
emptied the values; the form now remounts on clear. And a long dialog title ran
under the close button in both apps; the dialog header now pads its end edge past it.

## Fixed: App CI red on 5.19.0, 2026-10-18 (5.19.1)

`GeneratePDFDialog.test` received "Joã iva" for a typed "João Silva" on CI only.
Under jsdom, zag's combobox rewrites its input from an effect between keystrokes,
and the slower runner lost letters even at a 20ms typing delay. It is jsdom-only:
Chromium kept every key at 1x, 6x and 20x CPU throttling, so the client field is
unchanged. The three dialog tests now paste the client name in one input event. The
summary button's icon also changed from share to notes: it names the content, not
the channel.

## Landed: comparison history, 2026-10-19 (5.20.0, `development`)

Plan: `docs/superpowers/plans/2026-10-19-comparison-history.md`. A delivered
comparison PDF is now an entry in the one history list ("Marandu × Mombaça", PDF
avatar, client line), with the list's 30-entry cap, 90 days, pin limit and "Limpar
histórico". Tapping a row opens the comparison, replacing `/?history`; "Reenviar PDF"
rebuilds the report and writes nothing; each delivery makes a new frozen entry. Rows
without `kind` read as calculations, so there is no migration. Checked in Chromium at
360px and 1280px against a mocked API: search by the second cultivar, opening into
empty slots (no toast, and no frame of the empty state), back to `/` with the sheet
closed, opening over a filled pair with a working undo, and the resend preview. The
privacy policy names comparisons in the on-device history (`LEGAL_VERSION`
`2026-10-19`); the Batch B/C policy draft waits in
`docs/superpowers/plans/2026-10-19-legal-batch-bc/`.

## Landed: negotiations and Novidades, 2026-10-19 (5.21.0, `development`)

Batch B of the negotiations plan (`docs/superpowers/plans/2026-10-18-negotiations-usage-reports.md`).
Every PDF a seller shares or downloads, history reshares included, is recorded on the
server as a *negociação* (not a sale: the console says so on every page), and the console
reports on them. What exists, where it differs from the plan:

- **API.** `negotiation` domain, migration `00031`: `negotiations` plus
  `negotiation_items` (position 0 and 1), a 5-year prune trigger on `received_at`.
  `POST /negotiations` is idempotent on the device-generated id (201 new, 200 duplicate,
  no second event). The report routes are all `staffOrForbidBrand`; the superuser gate
  is inside the service, read from the database per request, so the plan's
  "superuser-only routes" are 403 there, not at the router. Geo comes from the IP at
  receipt and no IP is stored. `negotiations` is not on the brand allowlist.
- **App.** A separate `${appName}_outbox` IndexedDB holds the queue; it survives
  sign-out on purpose and a record uploads only under the session of the brand that made
  it. `NegotiationSyncProvider` sits beside `FeedbackSyncProvider`. PDFs with a client
  or farm name carry the `pdf.clientDataNotice` footer line (`withClientNotice`).
  Novidades: `whatsNew/changelog.ts` per language, `whatsNewSeen`, dot badges and "Novo"
  badges (`newFeatures`); `settleFirstRun()` runs in `main.tsx` before the terms gate.
- **Admin.** Relatórios › Negociações and the detail page, "Comparar com", change per
  row, "Última negociação". Client data, the list, the CSV and anonymise are superuser-only.
  Uso shipped in 5.22.0 (below); `nav.usage` is in the sidebar from then.
- **Legal.** `LEGAL_VERSION` `2026-10-19.2` (the 5.20 text already used `2026-10-19`).
  The policy already describes the Batch C usage ping (section 4.3), so sellers re-accept
  once. The art. 10 record is `docs/LEGITIMATE_INTEREST_ASSESSMENT.md`.

Decision: `main` is merged once, at 5.22.0, not at 5.21. Merging now would put a policy
describing a usage ping that has not shipped on the branch that deploys.

Open debt, honestly:

- Checked in Chromium: the Negociações report and detail pages at 1280 and 400 wide, as
  superuser and as plain staff (no page scroll, tables scroll in their own box, chart
  columns reachable by Tab), and Novidades plus both "Novo" marks at 360 and 1280 in pt
  and en. Not checked on a device: the offline queue draining after reconnect. Run it
  before the 5.22.0 merge.
- The outbox holds client and farm names in plain IndexedDB for up to 30 days and
  survives sign-out. The policy says so; it is a deliberate cost of not losing a send.
- "Anonimizar todas deste cliente" matches the trimmed, case-insensitive name exactly:
  a misspelling of the same client is a different client and stays.
- A negotiation outlives its code or brand under the name it had (the FKs are
  `ON DELETE SET NULL` and the names are snapshots). Only the 5-year prune or an
  anonymise removes the client's name.
- The prune trigger runs on insert, as `00024` does: a quiet system keeps expired rows
  until the next negotiation arrives.

## Landed: daily usage signal and the Uso report, 2026-10-19 (5.22.0, `development`)

Batch C of the negotiations plan (`docs/superpowers/plans/2026-10-18-negotiations-usage-reports.md`).
The app pings once per Brasília day per brand and the console reports on it. What exists:

- **API.** `usage` domain, migration `00032`: `usage_days` (one row per code, device and
  Brasília day, geo from the IP at receipt, no IP stored), purged after six months by a
  statement-level trigger that first folds each complete month into `usage_monthly_codes`
  and `usage_monthly_places` (no device). `usage_rollup_months` is the claim: `INSERT ... ON
  CONFLICT DO NOTHING RETURNING`, so concurrent statements never count a month twice.
  `POST /usage/ping` is `brandOnly`, answers 204 and emits no event; the server's Brasília
  day is the ping's day. `GET /reports/usage/{summary,breakdown,inactive}` are
  `staffOrForbidBrand` and open to all staff. A range reaching past the raw window reads the
  rollups: devices come back null, granularity is forced to month, the `rollup` flags are
  set, and the `device_type`/`os` breakdowns answer 400. The report query parser moved to
  `internal/reportquery`, shared with `negotiation`. New error `ErrInvalidUsagePing`
  (`invalid_usage_ping`, 400).
- **App.** `features/usage`, `useUsagePing` in `Layout` after legal acceptance. Once per
  Brasília day per brand (`usage-ping:{brandId}`), device id a random UUID (`usage-device-id`)
  kept across sign-out, skipped offline; a failure is dropped and retried on the next mount
  or resume. The body is only `device_id`, no time zone.
- **Admin.** Relatórios › Uso (`/reports/usage`, `nav.usage`, plus a row in the mobile
  account panel): scorecards, `UsageBreakdownTable`, `InactiveCodesTable`. The scorecards
  choose the chart metric through the `sort` URL param, "PDFs enviados" links to Negociações
  with the same period, and `useUsageReport` holds raw-only dimensions until the current
  range's summary says they are available.

Decision: `main` is merged once, now at 5.22.0, after the two device checks below.

Open debt, honestly:

- Not checked on a real device, both owed before the 5.22.0 merge: one ping per day when the
  app is opened twice, and the 5.21 offline negotiation queue draining after reconnect.
- The Uso page was checked in Chromium only against stubbed responses, not a populated API.
- Nothing caps the device ids per code: a client can inflate its own device count.
- Section 4.3 of the policy named the browser's time zone, which the ping does not send;
  the clause was dropped in all nine copies with no `LEGAL_VERSION` bump, since it only
  narrows what is collected.
- A range starting mid-month in the rollup era reads the whole month; the `rollup` note on
  the page says so.

Fixed from the pre-merge review (5.22.1): the API answered 400 to a name over 200 runes and
the app drops any record a 4xx refuses, so a pasted long client name lost the negotiation;
the API now cuts names to 200 runes instead. The ping's once-a-day gate used the
device's day while the server stamps Brasília's, so late evenings west of Brasília went
unrecorded; it now gates on the Brasília day.

Fixed after it (5.22.2, migration `00033`):

- Deleting a code cascaded its raw `usage_days` rows, so its usage in months not yet rolled
  up was lost. Rows now snapshot the code, the link is `SET NULL` and the old key is a
  unique index, so the rows fold and report under the deleted code.
- A ping for a month's last day committing after the next month's first ping took the claim
  was never folded. `usage_claim_horizon` now holds a month back until the 2nd of the next.
- `POST /negotiations` answered 200 to an id another code already held; it now answers 409
  `negotiation_id_conflict`, and the app drops the record as it does any permanent 4xx.
- A code renamed and later deleted reported under one key per name. A trigger on
  `partner_brands` now moves every usage store to the new code on a rename.

## Fixed: a startup update could blank the screen, 2026-10-18 (5.17.1)

Seen on the owner's phone: opening Cultivares as 5.17.0 installed left only the
background. The first visit loads `CultivarDetails`' chunk; the update applied at
startup had deleted the old precache, Vercel answered the old hash with `index.html`,
and with no error boundary the failed `lazy()` unmounted the whole root. Both apps
now reload once on `vite:preloadError` and wrap `<App />` in `AppErrorBoundary`.
Reproduced in Chromium against a build with the chunk deleted and an SPA fallback:
one reload, then the error state instead of a blank page. Not checked on a device.

## Landed: calculator QoL, batch 4 of 4, 2026-10-18 (5.18.0, `development`)

Batch 4 adds the calculation history and client suggestions. Each Calculate writes
to a device-only history, opened from the header as a bottom sheet: grouped by day,
searchable from six entries, a "Com PDF" chip, and an overflow menu per row with
share, pin, remove and, for a delivered entry, "Reenviar PDF". The PDF dialogs
suggest clients this brand already sent a report to. Nothing leaves the device.
`app/README.md` has the rules; the reasons worth keeping are below.

- **The history is its own IndexedDB database** (`${appName}_local`), not a store
  in `lib/db`. IndexedDB cannot downgrade, so a `DB_VERSION` bump there would make
  a rollback to 5.17.x throw `VersionError` on every device that ran 5.18.0.
- **A session is one run of Calculates editing the same calculation.** A Calculate
  updates the session's entry in place, and a form equal to an open entry moves
  that entry to the top, so nudging the price does not bury the list in near
  duplicates. Adding to a comparison, loading an entry or delivering a PDF ends
  the session. The session id lives in `sessionStorage`, since Android reloads a
  backgrounded PWA.
- **A delivered PDF freezes its entry** with client and farm, from the dialog's
  snapshot rather than the stored row, which can lag it. Frozen and pinned entries
  are never rewritten by a later Calculate or area edit; freezing a pinned session
  entry writes a new frozen entry beside it.
- **Retention:** 30 unpinned entries and 90 days, enforced inside the read
  transaction, so the 90-day prune happens the next time the app reads the list,
  not on a timer. Up to 10 pins, exempt from both limits. Client suggestions keep
  50 names for 90 days. Sign-out wipes the whole database.
- **"Reenviar PDF" writes no history** and waits for the BRS watermark: the
  watermark hook now reports loading from its first render, or a reshare of a
  BRS entry started before the logo resolved and failed. A cultivar since removed
  from the catalogue reshares with the generic watermark.
- **Clearing the history dismisses a pending undo**, whose action would otherwise
  put one row back into a history the seller just wiped.

Checked in Chromium at 360px with touch: the overflow menu, the clear confirmation
and the reshare preview each land above the sheet; search and the "Com PDF" chip
stay pinned with the day heading under them; rows are 64px with 48px menu targets;
a mouse drag on a row opens nothing; a swipe removes the row and the list closes
the gap. The check caught "Preparando o PDF" lingering 4s over the preview's share
button; a reshare now dismisses it once the preview is up. Not checked on a device.

The privacy policy (all nine copies, `LEGAL_VERSION` bumped) now names the history
and suggestions in §3.1: names enter the history on delivery and suggestions on
generation, both stay on the device, and expire as above.

## Landed: phone-first PDF reports, 2026-10-18 (5.17.0, `development`)

Both reports default to a 105×187 mm phone page; A4 is an option in both dialogs,
remembered per device (`sator-pdf-layout`). `app/README.md` has the layout rules.
Every subject header is right-aligned over its numeric column, tables repeat their
head on each page and never split a row, and a reverse calculation's target prints
as a "Meta" row. Renders were checked through pdf.js at both sizes: a single report
is 3 phone pages or 1 A4, a comparison 10 or 4. Not checked on a device.

## Landed: calculator QoL, batch 3 of 4, 2026-10-18 (5.16.0, `development`)

Batch 3 adds the reverse calculation: a segmented control above the weight field
switches "Quantidade (kg/ha)" for "Meta de plantas", a target of established plants
per m² (per linear metre inline). `calculate()` solves the forward formula for kg/ha,
rounds up to 0.1, writes it into the form and runs the forward calculation on it, and
the result leads with "Quantidade necessária". `FormState` gained `quantityMode` and
`plantTarget`; every snapshot reader goes through `normalizeForm`, so a form or
comparison entry cached before 5.16.0 opens in kg/ha mode. A loaded entry in target
mode recomputes kg/ha against today's PMS before it recalculates. The comparison card
and the shared text print the target; the shared text also carries the required kg/ha.
`focusNextField` now skips radios, or Enter on the pegamento field landed on the
segmented control. Both PDFs print the target as a "Meta" row above kg/ha since 5.17.0.
Checked in Chromium at 360px in pt: both segments fit on one line at 40px; not
checked on a device.

## Landed: `admin/` loads the legal documents on demand, 2026-10-17

`LegalPage` is `lazy()` by path, as in `app/`, and `LEGAL_VERSION` moved to its
own `version.ts`: in `documents.ts`, every reader of the version pulled in all six
`.md` files. The entry chunk went from 700,917 to 470,167 bytes; the documents and
the markdown pipeline are `LegalPage-*.js` (232,323 bytes), fetched only on
`/legal/*`. Checked in Chromium against the production build: `/` requests no
legal chunk, and `/legal/privacy` requests it once and renders the policy.

## Landed: deep pass over auth, SSE and offline sync, 2026-10-17

A second review of API auth, the SSE service and `app/`'s session handling. Every
fix has a test that failed first for the stated reason.

- **SSE could panic the whole server.** `Broadcast` sends to a snapshot of clients,
  and a stream's `events` channel was closed when it ended, so a send landing after
  the close panicked the process. The channel is never closed now.
- **Replay is the newest event per entity**, not every event since the client's id,
  and a brand session's events carry no staff id (`created_by` zeroed). The old
  "SSE is live-only" note was wrong: `app/` sends its stored `lastEventID`.
- **Each app acts as its own session.** `www.` and `admin.` are one site, so a
  browser signed into both sent both cookies, and a route open to both resolved the
  first: `admin/` ran as the brand on `GET /partners` and got 403. Access tokens
  now carry the requesting Origin as `aud`, and `RequireAuth` takes the cookie
  issued to the caller. Tokens minted before this have no `aud` and fall back to
  the old first-cookie rule until they expire, 15 minutes after deploy.
- **The client address is `X-Real-IP`, never `X-Forwarded-For`**, whose leftmost
  entry is whatever the client wrote. IPv6 is limited per /64, since one subscriber
  holds a whole /64 and a per-address key gave each device 2^64 fresh budgets.
- **The brand-login backstop is charged by every wrong code** (F-4 below). Charging
  only exhausted IPs never reached it under address rotation.
- **Refresh tokens no longer pile up.** Minting prunes the subject's expired rows,
  and deleting a user deletes its tokens; there is no foreign key since 00013.
- **A password reset revokes sessions before it spends the reset token**, so a
  revoke failure leaves the old password in place and the link still usable,
  instead of a new password beside live old sessions.
- **A refresh 401 now means only "no such token".** It answered 401 for a database
  failure too, which became a sign-out for every seller once the next fix landed;
  a failure is 500.
- **`app/` no longer keeps a dead session on screen.** `getMe` resolving null left
  the cached brand up while every call failed; it now signs out with a "session
  expired" banner. A refresh 403 carries its reason through, anything else is
  transient, and a refreshed 401 retries once, since another tab may have rotated
  the token and left a fresh access cookie behind.
- **`app/`'s event stream follows the session.** It opened at boot whatever the
  session, so it 401-looped on the sign-in page, and after signing in as another
  brand it stayed authenticated as the first: that brand's revoke signed the new
  one out. `AuthProvider` binds it with `bindSession`. A connect still in flight
  for the old brand could also open a second stream; state is per effect run now.
- `CultivarsProvider` no longer clears the cultivars store before writing into an
  empty one, a clear outside the transaction that could wipe a concurrent sync.

`TRUST_PROXY_HEADERS` is `true` in production (confirmed 2026-10-17), so the per-IP
limits key on the address Railway's edge reports.

## Found: SSE held every service-worker update, 2026-10-17

The API route in `sw.ts` matched `/events`, so the endless SSE response went
through Workbox's `NetworkFirst`, whose `cache.put` on it never resolves. Per the
Service Worker spec, `skipWaiting` activates a new worker only once the old one
has no pending events, so with SSE open the new build sat at `installed`
indefinitely, and the page either waited out `ACTIVATION_TIMEOUT_MS` into the
unregister fallback or kept the old build. Reported as "the old sw hadn't been
replaced". Reproduced in Chromium against a production build with a local SSE
stub: without SSE the new worker reached `activated`, with SSE it was still
`installed` 8s after `SKIP_WAITING`; with the route skipping `Accept:
text/event-stream` it activates, and SSE reports `fromServiceWorker: false` while
API GETs stay routed. The 2026-08-29 "Service worker ignored SKIP_WAITING" on a
frozen admin was most likely this, not the freeze; untested on the phone.

The R2 CORS policy was checked in the Cloudflare dashboard the same day: it lists
`admin.`, the bare domain and `www.`, GET only, so `sync-cors` has run.

## Landed: Tab then Enter calculates, and admin's create is a FAB, 2026-10-17

`motion`'s `whileTap` gives an element without a `tabindex` attribute `tabIndex =
0`, so the press wrappers around "Calcular resultados" and the result's buttons
were Tab stops: Tab from the last field landed on a `div`, where Enter does
nothing. Both wrappers now carry `tabIndex={-1}`; proved in Chromium, not only
jsdom. Any new `whileTap` on a non-focusable wrapper needs the same.

`admin/`'s create action is `CreateAction` on all six list pages: the labelled
toolbar button from `md`, an M3 FAB over the navigation bar below it. The old
phone shape was a filled square in the 52px app bar, and on Users, Codes and
Cultivars it had no accessible name, since its only text was `display: none`. The
navigation also lights a destination on its record pages now (`aria-current="true"`
there, `"page"` only on the list), and Cultivars moved to the Brands list pattern.
`app/`'s account card names seller and brand on two rows of one shape, seller
first, and the PDF carries the calculation trace as an appendix.

## Found: `app-ci` red from 5.5.5 to 5.7.0, so the API stopped deploying, 2026-10-16

`GeneratePDFDialog.test.tsx`'s BRS pre-flight stub (added in 4a9ca40) returned
`new Response(new Blob(...))`. Node 24 accepts a jsdom `Blob` there; CI's Node 22
does not (`TypeError: object.stream is not a function`), so the two tests failed
on every push from 62ff28e to 4d6921c while local runs stayed green. With **Wait
for CI** on, every `sator-api` deploy in that window was skipped: production
answered 5.5.3 with no current-password rate limit and no `GET /credits`. The
stub is now a plain `{ ok, status, blob }` object, like `usePdfWatermark.test.ts`.
Run the suites under Node 22 (`nvm exec 22`) before committing, and stub `fetch`
without wrapping a jsdom `Blob` in a real `Response`.

## Landed: legal documents follow resellers, 2026-10-16

Both documents were last read against the schema on 2026-08-29, before resellers
split codes from brands. All nine copies now say a code is issued to a partner,
owner or reseller, and tied to one brand; access records are keyed to that code.
The policy also discloses `legal_acceptances` (§4.2, basis art. 7º, VI), lists
DeepL as a provider that receives no personal data, and names report logos in the
on-device copy. The terms add that a code's sessions can end without wrongdoing
(code changed or deleted, partner deactivated) and that registered names, logos
and websites print on reports. `LEGAL_VERSION` is `2026-10-16` in both apps, so
everyone accepts again.

The policy caps acceptance records at "up to 5 years" after the relationship
ends, and nothing enforces it: `legal_acceptances` has no foreign key and no
prune, so a deleted user's or code's rows outlive the cap.

## Landed: the first sheet open no longer stutters, 2026-10-16

On a Poco X6 the first one or two cultivar sheet opens after every launch stuttered
mid-slide, then ran smooth. A CDP trace of the installed PWA showed 40 of ~95
frames dropped on the first open and a one-time 113ms `FinishPaintRenderPass` on
the GPU compositor thread — the driver's first-use cost for a render surface. The
slide itself was already a compositor animation, so "move it off the main thread"
had nothing to move. The surfaces were the backdrop's `blur(4px)` and the panel's
Chakra `fade-in`. Each removed alone, or a warm-up open at 1% opacity, only moved
the stall to a later open; removing both left no extra render surface, no stall,
and 0-2 dropped frames per slide. Both apps' drawer and dialog scrims are flat
now and sheets slide without fading (M3 does neither). Removing both was measured;
dropping the dialog blur too is for consistency, not measured.

## Landed: resellers, 2026-10-15

A store can now sell a brand it does not own. `brands` holds the product (owner,
logo, plate, BRS licence, standards); `partner_brands` is a code, a seller partner
selling a brand. The session subject is unchanged, so refresh tokens, login
analytics and legal acceptances keep resolving. API in `447f8cd` and `3dde1a9`
(`GET /partners` staff-only, 403 for a brand session; a code move resyncs
standards via `brand_standards`), admin in `3fb00ec..d40b6a1` (brands and codes as
separate entities, a `/codes` page), app in `789c1d1..c944653` (the footer stops
caching every partner and shows the seller's logo; the report footer prints the
store and the brand). Design: `docs/superpowers/specs/2026-10-14-resellers-design.md`.
Reversed on 2026-10-16 by the commercial manager: both footers show Basso then MHM
only; the seller and the brand stay in the report's watermark, and the seller's
logo moved to the app's account panel.

Also on 2026-10-16: staff emails match case-insensitively (stored as typed). Migration
00028 adds a unique index on `lower(email)` only when no two rows collide; if prod
has a case-only duplicate it logs a WARNING and skips, and `UpdateUser`/invite still
refuse new ones in the tx. Check the deploy log for that warning. The app keeps
report logo bytes in IndexedDB (`logo_images`, DB_VERSION 7), warmed right after
sign-in by `useWarmReportLogos`, so an offline report keeps the seller's, brand's
and licensed BRS logos; sign-out clears it. Queued feedback is stamped with its
brand and only sent while that brand is signed in.
Version 5.4.0 is bumped in a separate final commit so the head touches all three.

Open from it:

- **Task 14 has not been run.** The Chromium check of the footer patch and the PDF
  footer needs the local dev DB migrated and seeded first. Nothing here has been
  seen in a browser; jsdom is not evidence.
- **Settled after review:** the MHM and Basso URLs are confirmed. Admin's bottom bar
  is back to five: `/codes` pushed it to six, so Usuários moved out of it into the
  account panel below `lg` (`inMobileBar: false`). `PartnerBanner`, the app's
  `usePartners` and `getPartners` are deleted; an installed pre-5.4.0 app still
  calls `GET /partners` and keeps the 403 to itself.
- **Production data, after deploy.** Before it, compare Sempre's copies'
  standards against the originals. After it: move `1010` to Nova Safra and `9999`
  to Ponto Alto, delete the two "Sempre Ag Tech" brands, create Vetmais's Ponto
  Alto code, and untick `is_brs` on Piatã.

## Found: `app-ci` was red on every run from 2026-08-15, 2026-10-09

The last green `app-ci` run is `a0d3d51` on 2026-08-15. From 2026-08-29 every run
died the same way: `Worker exited unexpectedly`, one file short of the total,
nothing failing to look at, and the log carrying `TypeError: el.scrollIntoView is
not a function` at `src/utils/dom.ts:17`. Every `NumericField` focus calls
`focusAndScrollIntoView`, which defers a `scrollIntoView` by 300ms, and jsdom has
none. Locally `ComparisonVerdict.test.tsx` finishes ~200ms after the focus in its
fifth test, so the fork exits with the timer still pending; on CI the next tests
run past 300ms, the timer throws from a bare `Timeout`, and `setup.ts`'s
`uncaughtException` handler rethrows it and kills the worker.

Reproduced deterministically by focusing a `NumericField` and waiting 400ms; the
same probe passes with the shim. `setup.ts` now shims `scrollIntoView` beside
`scrollTo`, and `src/utils/dom.test.ts` pins both the deferred scroll and a timer
firing after unmount. The two per-file `scrollIntoView` shims went with it.
Confirmed on GitHub the same day: `7885f46`, 70 files / 440 tests, green.

Two costs while it lasted. Every `sator-api` release from 2026-08-29 on — six of
them — was a manual deploy after *Wait for CI* marked the automatic one `SKIPPED`.
And the Dependabot PRs that touch `app/` read red for this reason, not their own;
the two from 2026-09-13 were checked, the rest were not.

The 2026-09-02 entry below was wrong about its cause: CI on both `1807272` and
`9f31517` died of this, not of the missing `ResizeObserver`. Its four clean runs
were local, and nothing between 2026-08-15 and this fix was ever confirmed green on
CI.

## Landed: SSE no longer lands on top of the user, 2026-09-09

An SSE event replaced a whole domain list under whatever the user was doing, and
each event did it on its own. Four things came out of that, all on `development`:

**Every event cost a full refetch and a full cache rewrite.** Staff saving rows
one after another sent one event per row, and every connected device ran the
whole sync for each — on a phone, mid-sale. `useEntitySync` (both apps, byte
identical and now CI-diffed) throttles on the leading edge with one trailing run
at 800ms, which bounds the work to one sync per 800ms however fast the events
arrive — a tight burst costs two rather than N. The `session_revoked` and
`session_refresh` frames are deliberately *not* throttled: they are orders, not
changes to catch up on. The throttle defers, never drops — SSE is live-only, so
a dropped event is a client that is stale until the next unrelated one.

**The cache was empty for a moment on every sync.** Each sync cleared its store
and wrote it back as two transactions, so a read landing between them — the
details effect, a report being built — saw a brand with no cultivars at all.
Clear and write now share one transaction (`replaceCultivarCache`,
`replaceAllStandards`, and admin's four equivalents), which is the shape
`cacheBrsStandards` already had. The regression test races a read against the
replace; it fails on the two-transaction version with `expected [] to deeply
equal [...]`, which is the defect exactly.

**A held selection could stop resolving, silently.** The form keeps a standard
*id* and a cultivar *name*. Staff editing either left the select blank with no
message, and left a result on screen that had been computed against a row that
no longer existed. `findStaleSelection` reports which one broke and the
calculator clears it with a toast. Every guard in it errs toward silence: an
empty list reads as "not loaded yet", not as a deletion, or a cold start would
wipe the form restored from `sessionStorage` before the lists land.

**A report could change brand mid-flow.** Both PDF dialogs read `cultivars` live
to decide `is_brs`, which picks the watermark. An event landing while the user
typed the client name flipped it under an open dialog. Both now freeze the
cultivar and the standards list when the dialog opens and follow the live lists
again once it closes — the pre-flight BRS resolution still needs to be live
before Generate is pressed.

No busy flag was added. Once the four above are fixed there is nothing left for
it to guard: `calculate()` reads its lists synchronously from one render,
comparison entries are snapshots, and a built PDF is already bytes.

`"sync"` was in `app/`'s cultivar entity list and is emitted by no Go handler,
current or historical; `sse.brandVisibleEntities` would have filtered it out of
a brand session anyway. Dropped. The entity strings now live one file per app
(`features/events/types/entities.ts`) so the next rename can be checked against
`api/internal/*/service.go` in one place.

## Landed: the admin freeze was the logo ink measurement, 2026-09-09

Reported as admin locking up in Firefox — page rendered, no click registered.
Not an overlay and not a render loop: `t` is `useCallback`-stable so `PmsGrid`'s
load effect cannot loop, and every dialog is controlled by an `open` prop rather
than conditionally unmounted. It was the main thread, held synchronously by
`analyseInk`.

`analyseInk` pushed one `[r, g, b]` array per ink pixel into two lists, and
`mean()` then allocated another per pixel in its `reduce`. Measured on V8, which
is the optimistic engine for this pattern:

| artwork | before | after |
|---|---|---|
| 1024×1024 (API-capped) | 173 ms, +122 MB | 59 ms, +0 MB |
| 3000×3000 | 1254 ms, +674 MB | (never reached) |
| 5000×5000 | 3107 ms, **+1535 MB** | (never reached) |

Two independent defects. The allocation is one: running totals per population
replace the pixel lists, and the arithmetic is unchanged, so every existing
behaviour test stayed green. The other is that `ProcessLogo` caps uploads at a
1024 box but `PartnerDialog` and `PartnerBrandFormDialog` measure
`URL.createObjectURL(logoFile)` — the raw file, before any cap — so a designer's
5000px PNG was read at full size. `getImageData` alone hands back 100 MB there.
`measureInk` now draws into `sampleDimensions(w, h, SAMPLE_MAX_DIM)`, and
`SAMPLE_MAX_DIM` is 1024 deliberately: it is the box the API stores, so every
already-uploaded logo is measured exactly as before and a preview measures the
artwork that will actually exist.

**Downscale by averaging, never by point sampling.** The first version set
`imageSmoothingEnabled = false`, reasoning that a blended pixel is a colour in
neither ink population. That was wrong for this domain and the sweep caught it:
nearest-neighbour drops a wordmark thinner than ~3 rows in a 5000px file
outright, `lightInk` comes back `null`, and the recommendation flips from dark to
light — the invisible-wordmark answer the panel exists to prevent. Canvas
averaging is premultiplied, so ink over a transparent background is recovered as
its own colour rather than a blend: `#AACEBB` survives exactly, down to a
one-row wordmark, and an opaque two-population file holds to a 0.2% band.

Bounded per-pixel work is the rule this shares with the PDF watermark, which
resamples to 200dpi before touching alpha. Byte size does not bound pixel count —
flat logo art compresses so well that a small PNG can carry tens of megapixels.

## CI went red on the 5.2.0 merge, and production split, 2026-09-02

`app-ci` failed on the merge commit with `64 passed (65)`, `Worker exited
unexpectedly`, and nothing failing to look at. `sator-api` has *Wait for CI*, so
its deploy went `WAITING` and then `SKIPPED`; Vercel does not wait for Actions, so
**`app` shipped 5.2.0 while the API stayed on 5.1.11** — confirmed by pulling the
live bundle (`logo_plate` present) against `GET /health` (`5.1.11`). Migration
`00026` did not run.

What that cost while it lasted: `app` fell back to the light plate for every brand,
which is what it did before, so no regression. `admin` was the sharp edge — the
plate picker POSTs `logo_plate` to an API that ignores the field, so a save reports
success and the plate silently does not stick.

Two defects, not one, and the second is the real cause:

- `app/src/test/setup.ts` had no `cleanup()` + macrotask hook, the one `admin/`
  gained earlier the same day. Added.
- **`app/` never shimmed `ResizeObserver`.** `admin/`'s setup shims it and its
  comment claimed the shim set was "the same one `app/` keeps"; that was false.
  zag's popper drives `@floating-ui`'s `autoUpdate` from a rAF that outlives the
  test, so the throw arrives with no test to attach it to, becomes an unhandled
  rejection, and `app/`'s `uncaughtException` handler rethrows it and takes the
  worker down. Reproduced locally in `AccountSurface.test.tsx` — the account
  popover, which this release touched.

Three clean local runs before the fix proved nothing: the crash needs CI's slower
runner. What proved it was reproducing the *rejection* locally after adding the
cleanup hook, which widened the window enough for the rAF to fire. Four clean full
runs after both fixes, 65 files / 407 tests, zero unhandled errors.

**Corrected 2026-10-09:** those runs were local. CI on this merge and on `9f31517`
died of the `scrollIntoView` timer, not of this — see the 2026-10-09 entry.

The API still needs a *Deploy Latest Commit* by hand: the fix touches no `api/`
file, and `sator-api`'s watch path is `/api/**`, so a green CI alone will not
trigger it.

## Merged to main: 5.2.0, 2026-09-02

`development` → `main` as a **`--no-ff` merge, deliberately, on a branch that
could have fast-forwarded**. Each `vercel.json`'s `ignoreCommand` diffs only
`HEAD^ HEAD`, and the last of the four commits touches `admin/` and `docs/` only.
A fast-forward would therefore have built `admin` and **skipped `app`**, leaving
`Header.tsx`, `AccountPanel.tsx` and the `logoPlateDark` role in the repository
but not in the deploy — every brand still painted on the light plate for real
users, which is the whole defect this release fixes. The merge commit's first
parent is the old `main`, so the diff spans all four commits and every project
builds.

For the same reason the documentation update landed **before** the merge rather
than on top of it: a docs-only commit at `main`'s head would have skipped both
frontends just as thoroughly.

Watch after the push: migration `00026` runs on deploy, and `sator-api` has
*Wait for CI* on, so any red workflow on the merge commit marks its deploy
`SKIPPED` with nothing but a deployment record to show for it.

## Landed: the logo plate, 2026-09-02

A brand's logo can be light ink. `Sementes Germano Golden` ships a dark-green
mark plus a near-white "GOLDEN", and the white half was invisible everywhere the
product paints a logo — the admin cards, `app/`'s header, the account panel. The
plate was the same in both themes (`logoPlate` is `transparent` in light and
`gray.200` in dark, so it is light either way), which is correct for dark ink and
fatal for light.

Measured before deciding anything. Splitting the artwork's non-transparent pixels
into a dark and a light population and computing WCAG contrast against each
candidate plate: the green mark reads 4.33:1 on white and 4.07:1 on `gray.900`;
the wordmark reads 1.03:1 on white and 10.29:1 on `gray.900`. There is no
compromise tone — on `gray.400` the two measure 1.70:1 and 1.49:1. So one flat
dark plate serves the whole mark, and the file was never the problem.

What landed:

- `logo_plate` on `partners` and `partner_brands` (`00026`), `TEXT NOT NULL
  DEFAULT 'light'` with a `CHECK`, so no read site in either frontend handles a
  null. `image.ResolveLogoPlate` validates it **before** the upload in both
  create paths — a rejected value must not leave an orphan object in the bucket —
  and `myerrors.ErrInvalidLogoPlate` carries a code the frontends can branch on.
- The field rides every projection: five partner constructors, six brand ones,
  and the separate `partner_brands/auth` DTO that `app/` reads at `/auth/me`.
  Each got its own test first; two brand mappers and the auth DTO were caught
  dropping it silently, which is exactly the failure a joined-row mapper makes.
- `admin/`'s `LogoPreviewDialog`: click a card's logo plate and the logo opens
  large, on the plate it will really use, beside a preview of the PDF watermark
  at its real 9% alpha. Each preview is labelled with the deploy it stands for,
  by the configured app names rather than the folder names `app` and `admin`,
  which mean nothing to the staff reading them. It samples the pixels in a canvas
  and prints the measured contrast per plate with a recommendation.
- The same field is in both upload forms, and the earlier reasoning for leaving it
  out was wrong. "At create time the logo has not been uploaded yet" is true of the
  *bucket*, not of the browser: the chosen `File` already has an object URL, which
  is same-origin, so it renders large and its canvas sample needs no bucket CORS at
  all. The contrast numbers are therefore available at the one moment they are most
  useful — before the brand exists. `components/common/logoArtwork.tsx` (`LogoPlateField`,
  `LogoInkReadout`) and `logoInk.ts` (`useLogoFacts`) are shared by the panel and both
  forms so the three cannot drift. The field appears only once there is artwork on
  screen; with none, a light/dark radio really is a guess.
- Two panes above `md`, one column below, in a `3xl` dialog: this is a
  comparison, and stacked in a `md` window the numbers sat a scroll away from the
  art. The plate picker stays in the first pane under the preview it repaints, so
  a phone does not scroll past a second preview to reach it.
- Two things the panel deliberately does **not** have. A checkerboard preview for
  a baked-in white background: the dark plate already exposes that box, so it is
  a measured line of text (`hasTransparency`) instead of a fourth preview. And a
  watermark-opacity slider: it would move only the preview, teaching the reader a
  number the report never prints. If per-logo watermark correction is ever
  wanted, derive it from the measured ink the way the watermark's size is already
  derived from ink area — do not hand-tune it against a blank white page, which
  is not the background the mark actually lands on.
- Both frontends read the field through a small per-app `logoPlateBg`; the new
  `logoPlateDark` role is byte-identical in both `semantic.ts` copies and is the
  one colour token with no `_light`/`_dark` pair, because the plate must not
  follow the viewer's theme.

Two things worth remembering:

- **The measurement needs bucket CORS.** The canvas sample loads the presigned
  URL with `crossOrigin`, so `admin`'s origin has to be in `ALLOWED_ORIGINS` or
  the panel shows the logo and no numbers. Verified in Chromium: against the dev
  bucket, which does not list `localhost`, the preview renders and the
  measurement block is absent; with a CORS-permissive intercept the same run
  printed `1.03:1` light, `4.07:1` dark, "Recomendado: fundo Escuro". Deliberately
  a second `Image`, never the one on screen — a bucket that answers without the
  header must cost the numbers, never the preview.
- **A dialog left open at the end of a test file crashes the worker.** Zag's focus
  trap schedules a return-focus timer; if the file ends first, it fires against a
  torn-down `document` and vitest reports `ReferenceError: document is not
  defined` attributed to whatever file happened to be running. It moved between
  `PartnersGrid.test.tsx` and `RenameStandardDialog.test.tsx` across runs, which
  is what gave it away. Closing the dialog inside the test is not enough on its
  own — Testing Library's own cleanup hook runs *after* a file's `afterEach` and
  re-arms the timer — so `admin/src/test/setup.ts` now calls `cleanup()` itself
  and yields one macrotask. Four consecutive full runs clean; before it, one run
  in three failed and the blame moved between three different files. Not a retry:
  the timer is drained while the document still exists. `app/` has the same
  library and no such hook, and has not shown the failure — left alone.

Observed once, not reproduced, written down rather than swept up: in one full
`admin` run, `CultivarsTable > filters cultivars by the displayed trade genus`
failed with `Unable to find an accessible element with the role "combobox" and
name /gênero/i`. It has the shape of the race family above — the genus filter
only exists above `md`, so it depends on `useBreakpointValue` resolving a tick
after mount — but four later full runs and three runs of the file alone were all
clean, so there is nothing yet to fix and no retry was added. If it returns, the
write to look at is that breakpoint resolution, not the query.

Verified: 323 Go tests, 278 in `admin/`, 407 in `app/`, `gofmt`/`go vet` clean,
both frontends type-checked and built, `check:tokens`/`check:csp`/`check:sw`
clean, and the whole flow driven in Chromium against the real API — plate saved,
card repainted, both directions, at 1280px and at 520px.

## Landed: the owed browser and device pass, 2026-09-01

Samuel drove the two checks this file had carried open since 2026-08-17 and
reported both clean, so they leave "Open right now".

**Browser pass**, on the list owed since 2026-08-17: the tonal
add-to-comparison button, count rounding on both screens, the reworked action
row at the end of `/comparison`, and both bottom sheets on the shared shell —
the last a regression check, since the cultivar sheet lost its footer close.
Drag-to-dismiss on the trace sheet had already been confirmed on a real device
on 2026-08-17.

**Silent update, on a device.** The prompt is deleted and 5.1.7 applies a
waiting build at startup only; the frozen-PWA cycles behind that decision are in
the 2026-08-29 entries below. What was owed was one launch after 5.1.7 went
live, and it landed with nothing on screen — which is the whole behaviour, since
the users are selling with the app open.

Still open and *not* covered by this pass: the 2026-08-29 desktop items below,
which name specific checks against `www.calculadoraspv.com.br` at full width.

## Landed: why the API stopped deploying, 2026-09-01

`api.calculadoraspv.com.br` answered `5.1.8` against a `main` on 5.1.11. Nothing
was misconfigured — two independent gates each did their job, and the
intersection of the two is what stalled it.

`sator-api` deploys from `main`, root `/api`, watch path `/api/**`, **Wait for CI
on**. Every deployment record after the last success (`402897c`) came back
`SKIPPED`, in two shapes worth telling apart: five instant skips with no `reason`
field — the watch path correctly ignoring app-only commits — and three that sat
in `WAITING` for minutes first (`234bcf3`, `00f896d`, `49f4d74`). Those three are
exactly the commits that carried `api/VERSION`. Railway's rule: *"If any workflow
fails, the deployments will be `SKIPPED`."*

So **a red frontend workflow blocks the backend deploy**, because Wait for CI
watches the commit's whole check suite, not the `api/` workflow. `49f4d74` is the
reproducible case: it deleted `NavigationDrawer.tsx` and left it in
`app/scripts/migrated-files.json`, so `check:tokens` failed and took `app-ci`
down with it — fixed in `8957adc`. The other two could not be pinned from here
(private repo, no `gh`) and no deterministic failure reproduces at those commits;
the CI-race class is the likely answer. After `8957adc` every commit touched only
`app/`, so the watch path skipped them all and nothing recalled the backend.

The trap to remember: **an `api/` change that lands on a red commit needs a later
`api/` commit, or a manual deploy, to ever ship.** Nothing alarms — the only
trace is a deployment row you have to click "Show Skipped" to see.

Two fixes landed with this:

- **`api-ci.yml`'s `deploy` job is gone.** It POSTed `environmentTriggersDeploy`
  with `serviceId` hardcoded to `dev-sator-api` on every branch, so a push to
  `main` asked *dev* to republish its own source. Worse than the wrong target: a
  forced redeploy bypasses both the watch path and Wait for CI, which is to say
  it exists to defeat the gate that just stopped a red build. Railway's native
  per-branch deploy already covers the job. Don't add it back.
- **`development` fast-forwarded to `main`** — it was 208 commits behind, still
  on 5.0.0, which is the whole reason `dev.api.calculadoraspv.com.br` answered
  5.0.0. It is not a staging branch; it is what `dev-sator-api` deploys.

Closed by a manual *Deploy Latest Commit* on `sator-api`, 2026-09-01:
`api.calculadoraspv.com.br/health` now answers 5.1.11, matching both frontends
and `main`.

## Landed: a production sweep on a real device, 2026-08-29

The installed PWA on a real Android phone was driven over the DevTools protocol
(`adb forward tcp:9222 localabstract:chrome_devtools_remote`) against
`www.calculadoraspv.com.br`, not a dev server. Every flow a client uses was
walked: cultivar → padrão → PMS, the SPV maths, area scaling, comparison with
two entries, the cultivar sheet, the PDF, the account sheet, theme, all three
languages, and an offline reload. The maths and the offline path were right.
Five things were not.

**The partner watermark never once reached a report.** R2 answered the presigned
GET `200` with no `Access-Control-Allow-Origin` header at all, so
`fetchImageAsDataUrl` threw and `chrome.ts` stamped the bundled MHM and Basso
logos instead — working exactly as coded, never as intended. The `<img>` in the
header always rendered, which is what hid it: a no-CORS image load needs no
header, `fetch` does. Fixed by bucket configuration, not code. The origin list
must carry **`www.`** — that is the origin the app runs on, and CORS matching is
exact string.

**Watermarks were also mis-sized and enormous.** A fixed 28mm height sized a
near-square partner mark at 32×28mm next to a 67×28mm wordmark, and the 1024px
logo was embedded whole: 3.9MB for a one-page report that gets shared over
WhatsApp from rural mobile data. They are now sized by equal ink area
(2200mm², capped 120×60mm), resampled to 200dpi before the alpha bake, and the
document is built with `compress: true`. Same page, 110KB — measured by
rendering both geometries side by side through pdf.js before either was kept.
The bundled fallbacks moved from the 160px footer assets to the full-size logos,
which the resample step now takes down rather than up.

**SSE died for minutes at a time and hammered while dead.** ~90 consecutive
`401`s on `/events` in one buffered log. `EventSource` sends no header and
cannot renew an expired access cookie, and the provider retried every 3s
forever, so the stream stayed dead until some ordinary fetch happened to
refresh. Both providers now call `refreshSession()` before any retry and back
off 3s → 60s, resetting on `open`. `refresh` is exported as `refreshSession`
from each app's `auth.ts` and imported **by path**, not through the auth
barrel, which imports the provider back.

**Sign-out left private images cached.** `caches.keys()` on the device still
held `images` beside `images-v2`; `CLEAR_IMAGE_CACHE` only deleted the current
name and `cleanupOutdatedCaches()` only prunes workbox's own precaches. The
worker now sweeps the retired names too, and drops them on `activate` so it
happens without waiting for a sign-out.

**The app CI failure was not a test failure.** `64 passed (65)` with
`[vitest-pool]: Worker forks emitted error`. Nothing asserted wrong — a worker
process died. The suite had no `fetch` stub, so provider bootstraps really
resolved `VITE_API_BASE` (`api.example.com.br` on CI, and `localhost:8080`
here, which is a live dev API). A rejection landing after its file finished is
an unhandled rejection, Node turns that into an `uncaughtException`, and
`setup.ts` rethrows anything it does not recognise — which takes the worker
down. `fetch` is now stubbed to a 503 in both apps' setup; a test that needs a
response stubs it itself. Peak RSS locally is 675MB, so this was never memory.

**A cost advantage was reported as a ratio.** Cost per 1.000 plantas showed
`↓ 488,3%` — arithmetically `(high-low)/low`, the loser's surcharge, printed
under an arrow that reads as a saving. Nothing is 488% cheaper. `indicator()`
now divides by `high` when `higherIsBetter` is false, so a cost advantage is the
saving off the higher price and cannot pass 100%. Higher-is-better metrics keep
the ratio, which is the right reading for stand per hectare.

**The results panel does clear, but not from navigating.** Results already
persist under `spv-calculator-result` and survive tab switches — confirmed on
the device. What clears them is `addToComparison`, on purpose
(`useSpvCalculator.ts`), so the same entry cannot be added twice by accident.
No change made.

**The PWA update button, the thing that started the sweep, could not be
reproduced.** A real 5.1.1 build was deployed to fire a genuine waiting worker;
on a warm foreground document the button reloaded onto the new build correctly.
The failing case is a phone that has had the PWA backgrounded — Android freezes
it — which is still owed a test with `Page.setWebLifecycleState`.

## Landed: the update prompt is gone, 2026-08-29

Three device cycles in, the conclusion was that the whole prompt was the wrong
shape for these users. They are salespeople standing in front of a farmer with
the app open; a reload under them drops the screen they are showing, and the
state of a service worker is not something to ask them about. So there is no
toast, no button and no decision.

`main.tsx` calls `registerServiceWorker()` outside React. A build that is
already waiting takes over while the boot screen is still up; one that arrives
while the app is open sits in `waiting` until the next launch — or until the app
comes back from being away 30 minutes, which the device forced into the design:
Android resumes a frozen PWA into the *same* document, so a build that landed
while it slept was never applied and the flag capping the reload never cleared.
Both were watched happening on the phone: 5.1.8 waiting, `performance.now()` at
654s, still serving 5.1.7. The hourly poll
and the visibility check still run, so the next build is downloaded ahead of
time — they just never take over a running document. The `sessionStorage` flag
that used to suppress a phantom prompt now caps the startup path at one reload
per session, so a worker that can never activate cannot charge a re-precache on
every launch. `UpdatePrompt.tsx` and seven i18n keys per dictionary are deleted.

The trade, stated plainly: a phone left open all day runs yesterday's build
until it is opened again. Everything below is the investigation that led here.

## Landed: the update button was never dead, 2026-08-29

Reproduced on the real phone, on a genuinely frozen PWA: both apps were left on
5.1.1, backgrounded with a HOME intent, frozen with CDP
`Page.setWebLifecycleState: frozen`, and 5.1.3 was deployed while they sat
there. Resuming the customer app produced a waiting worker in state `installed`
and the toast. Tapping **Atualizar** did everything it was supposed to:
`SKIP_WAITING`, activation, reload. The document that came back was running
`assets/index-Cwd8s0Q2.js` — the new build — with `performance.now()` at 3.2s.

It also came back **uncontrolled** (`navigator.serviceWorker.controller` null),
with no waiting and no installing worker, and with the toast up again. That is
the whole bug. The reload starts while the new worker is still activating, so
the fresh document has no controller; `registration.active` then changes under
it, `notifyIfWaiting`'s takeover branch fires, and the app offers an update for
the build already on screen. Nothing on the screen changes across the reload
either — same route, same empty form — so from the outside the button dismissed
a toast, did nothing, and the toast returned. Tapping it a second time found
nothing waiting, fell through to a plain reload, came back controlled, and the
toast stayed gone: the "it seems to have updated after I reopened it" part of
the report.

The second cycle, against 5.1.4 on a frozen admin with the console attached at
tap time, printed the rest of it:

```
[console.error] Service worker ignored SKIP_WAITING; dropping it and reloading
```

A worker the phone stopped drops the first message outright. One message and one
15s wait meant the tap was followed by fifteen seconds of nothing — the toast
already dismissed, no spinner, no reload — and then the unregister fallback,
which does land the build but re-precaches ~5MB on mobile data. That fallback was
written as a last resort and is simply where a frozen app updates.

Retrying the message was tried and reverted: four posts 3s apart went unanswered
on the device exactly like one did, so the retry bought nothing and only added
code. What the measurement did buy is the wait — activation now gets 4s, not 15s
(a live worker takes well under one), and the install phase keeps its own 15s.
The tap also raises a `loading` toast (`common.updatingTitle`) immediately, so
the seconds before the reload are visible instead of reading as a dead button.

`pwa.ts` also flags its own reload in `sessionStorage` (`pwa-update-reload`) and
the next document swallows exactly one prompt, within a 30s grace window. That
started as takeovers only, which the third device cycle proved too narrow: the
unregister fallback reloads into a *fresh* registration whose worker sits in
`waiting` for a moment, so the prompt came back through the `held` branch on a
document already running the newest build. Both branches are suppressed now.
Anything after the window still prompts.

The pre-existing "stays quiet on a first install" test was fixed while adding
these: it fired `updatefound` before the registration promise resolved, so the
listener it meant to trigger was not attached and the assertion could not fail.

## Landed: documentation refresh and repo cleanup, 2026-08-29

Every rule the sweep above produced was written into the docs it belongs in:
`CLAUDE.md` (no test reaches the network, the Vercel `ignoreCommand` trap, the
`www.` CORS origin, the SSE refresh-and-backoff, retired caches, the PDF
watermark geometry), `HANDOFF.md` §3.3, §3.4, §6 and §7, `api/README.md`'s
operator commands, `app/README.md`'s service-worker and new PDF sections, and
`admin/README.md`'s events section. `CLAUDE.md` absorbed six new rules and came
out roughly its old length; the READMEs carry the detail it points at.

`docs/superpowers/plans/` (23 landed execution checklists, 1.3MB) and
`comparison-system-refactor.md` were deleted — `specs/` stays, since it is the
design record and CI's icon-family error cites one. `docs/superpowers/README.md`
now says so, because older specs still name plan paths. Also removed:
`app/src/assets/{splash,adaptive-icon,icon-foreground-1024}.png` and
`react.svg`, 2.2MB of native-app and Vite-template leftovers referenced by
nothing — the shipped icons are in `app/public/`, and `icon.png`/`favicon.png`
stay as masters.

**A push to `main` does not necessarily deploy.** Each `vercel.json`'s
`ignoreCommand` runs `git diff --quiet HEAD^ HEAD -- .`, which sees only the
head commit: a push whose last commit is docs-only skips the build for both
apps, silently, however much app code the push carried underneath. Land the
deployable commit last, or redeploy from the dashboard.

## Landed: LGPD compliance pass, 2026-08-29

Four things, all driven by reading the policy against the schema rather than
against the plan.

**The policy itself** was rewritten across `{pt,en,es}` and is now seventeen
sections: a controller and Encarregado block, a purpose-to-legal-basis table
(art. 7º), the international transfer disclosure the schema always required
(art. 33, II — Railway, Cloudflare R2, Resend and DeepL all sit outside Brazil),
a retention table, the complete art. 18 rights list with the art. 19 deadlines,
the art. 48 incident duty, an 18+ statement, and acceptance that is no longer
consent-by-use. `LEGAL_VERSION` was `2026-08-29` in both apps.

**The controller block is filled** as of 2026-08-29, from the CNPJ card Samuel
supplied: ALEXANDRE AULER KRABBE LTDA (AK Soluções Integradas), CNPJ
35.340.897/0001-87, Rua Cinderela 152, Carandá Bosque, Campo Grande/MS,
79032-520. All nine copies carry it — `docs/` plus each app's
`features/legal/assets/`. `LEGAL_VERSION` stayed `2026-08-29`: naming the
controller filled a blank the same day the document was published rather than
changing any term, so nobody is asked to accept twice.

**The Encarregado is Samuel, reachable at the existing support address**
(`suporte.calculadoraspv@gmail.com`), so §16 no longer lists a separate support
mailbox — one address answers both. That is a named person discharging art. 41
today, not a permanent arrangement: it moves with the system, and whoever
inherits it inherits the duty. Republishing the policy with a new name is the
handover step nobody will remember, so it is written down here.

**`login_analytics_events` had unbounded IP retention**, which was the largest
live exposure in the schema. `00024` adds a `created_at` index and a statement
trigger calling `prune_login_analytics_events()`, which deletes past six months
— the window Marco Civil art. 15 obliges for access records, and now the window
the policy states. Pruning on write rather than on a scheduler because there is
no scheduler here to depend on.

**Acceptance is now recorded server-side.** `00025` adds `legal_acceptances`
(subject id, subject type, document version, timestamp) with a unique index on
subject plus version; `internal/legal` exposes `POST /legal/acceptance` and
`GET /legal/acceptance/{version}`, both `protected`, since both subject types
accept the same documents.

The wiring is the part worth remembering. The gate in `App.tsx` renders *above*
the router and before `/sign-in`, so at the moment somebody accepts there is no
session to attach a record to and a naive POST 401s. So `localStorage` stays the
gate — a UX flag, not evidence — and `useLegalAcceptanceSync` posts the proof
from `ProtectedRoute` once a session exists, guarded by a
`legalAcceptanceSynced` marker and retried on the next mount if it fails. The
endpoint is idempotent on `(subject, version)`, so a duplicate POST is free.
`features/legal/api/legal.ts` imports `fetchWithRefresh` by path rather than
from the auth barrel: `ProtectedRoute` lives *in* that barrel, and the barrel
route closes an import cycle.

## Landed: SVG uploads, 2026-08-29

Three admin file pickers advertised `image/svg+xml` while the engine decoded
through Go's image packages, which cannot read SVG. The `accept` attribute was
a lie for however long it had been there.

Rather than narrow the pickers, the engine now handles it: `internal/image/
svg.go` sniffs the root tag in the first kilobyte (SVG has no magic number) and
rasterizes with `oksvg` + `rasterx` — pure Go, no cgo, no network or filesystem
access from the stream parser. It rasterizes at `maxDim` rather than at the
`viewBox`, because the source is vector and a 24×24 icon should still upload as
a full-size logo. Everything still lands as a transparent PNG.

**`oksvg` ignores `<text>` and drops it without an error.** A logo with live
text rasterizes with the text missing and nothing complains. Text has to be
converted to outlines before upload. That is the whole reason to hesitate about
this dependency, and it is in `CLAUDE.md` for that reason.

## Landed: `main` adopted as the mainline, 2026-08-28

`main` and `development` had **no common ancestor** — two separate root commits,
`05d7ba5` and `177313a`. `main` had sat at `0eb8c4f` since 2026-05-28 with the
backend still under `back/`; `development` carried 835 commits and the `api/`
rename. `git merge` refuses that outright, and
`--allow-unrelated-histories` would have produced a conflict in nearly every file,
since both sides share paths but no ancestry.

Joined instead with a merge commit built by hand, which needs no force-push and
loses nothing:

```sh
NEW=$(git commit-tree development^{tree} -p main -p development -m "...")
git merge --ff-only "$NEW"
```

The tree is byte-identical to `development` (both `be8b84a`) and both roots are
parents, so `git merge development` works normally from then on — proven by the
two follow-up merges the same day. `main`'s old history is preserved as the first
parent rather than discarded.

Three things this exposed, all pre-existing:

- **The icon guard had never passed.** `cross-app-guards-ci.yml` enforced
  `react-icons/lu`, but `78afda3` swapped both apps to Material on 2026-08-09, a
  week *before* the guard landed on 2026-08-16. All 57 imports are
  `react-icons/md`. It had been red on `development` too; `main` only made
  someone look. Guard corrected, not the code.
- **Two more instances of the assertion-races-a-write flake**, the same family as
  `109b9db`. `SPVCalculator`'s emphasis test ran the file's heaviest sequence on
  the 5000ms default while its ten neighbours carry `}, 15000)`. `SignIn` seeded
  `spv-calculator-form` in `sessionStorage` while `useSpvCalculator` was mounted,
  and that hook's persist effect overwrote the seed with the empty form — the
  `''` CI reported is `emptyForm.cultivarName`, not an absent key. A third,
  `admin/`'s `CultivarsTable`, raced the commit that portals `PageActions` into
  the header slot. None reproduce locally; the argument is the mechanism, not the
  runs.
- **Dependabot was flooding Vercel.** The per-ecosystem groups covered only
  `["minor", "patch"]`, so every major opened its own PR and every PR was a
  preview build. Majors are grouped now, and each `vercel.json` carries an
  `ignoreCommand` skipping `dependabot/*` and commits that touch nothing in the
  project's root directory. Existing PR branches predate the file and keep
  building until closed — the dashboard's Ignored Build Step is the immediate
  stop.

Also worth knowing: `api-ci.yml`'s `deploy` job fires on every push to `main`,
`v2` or `development` and its `serviceId` is hardcoded to `dev-sator-api`, so a
push to `main` redeploys *dev*. And `Design Tokens` in the Actions sidebar is a
deleted workflow — `design-tokens-ci.yml`, folded into `cross-app-guards-ci.yml`
by `bcb0d91`. GitHub keeps the entry for any workflow with historical runs.

## Landed: a seamless splash-to-app handoff, 2026-08-26

On a real device the Android install splash showed the icon's background as a
**visible circle** on white — `background_color` was `#ffffff` while the icon
artwork is full-bleed `#146430` (`app/`) / `#151A16` (`admin/`), and Android
masks a maskable icon to a circle. Both manifests now set `background_color`
*and* `theme_color` to the icon's own background, so the splash is one flat
surface and the circle disappears.

That reverses the reasoning in the 2026-08-26 icon entry below, which kept both
at `#ffffff` to avoid a green flash followed by a white one. The flash was real;
the fix is that the boot screen no longer follows the theme. There is no
per-theme manifest colour in Chrome — `background_color` is a single static
value — so seamless in *both* themes requires the boot screen to commit to the
splash colour and hand off from there:

- `--boot-brand` is the manifest colour, identical in light and dark, and paints
  the boot layer. `--boot-bg` stays theme-aware and paints `body` *underneath*,
  which is what the fade lands on. `--boot-track`/`--boot-indicator` are picked
  for the brand surface, so they no longer switch on `data-boot` either.
- The boot markup moved **out of `#root`** to a fixed sibling `#boot`. Inside
  `#root`, React's first commit swapped it away in one paint — a hard colour cut.
  As an overlay the app renders underneath it and `BootHandoff` fades it out.
- `BootHandoff` (`components/common/`, one copy per app) runs under `Provider`,
  sets `data-leaving`, and removes the node on `transitionend` **with a 600ms
  timeout fallback** — `transitionend` never fires on a backgrounded tab, and
  without the fallback the overlay would sit over a working app forever. It was
  inline in `main.tsx` first; `react-refresh/only-export-components` rejects a
  component in a file with no exports.
- The boot script no longer writes `theme-color`; the static `<meta>` carries the
  manifest colour until `ColorModeProvider` takes over at mount, which is the
  same moment the overlay leaves. `data-boot` stays — it still drives `body` and
  `color-scheme`. **Both `sha256-` pins were replaced** from `check:csp`.
- `.boot-icon` is `min(53vw, 224px)`, matched to the icon Chrome paints on the
  splash (≈53% of viewport width, measured off the device screenshot), with a
  `srcset` so a 2x phone takes the 512 — at that size the 192 upscaled soft next
  to a crisp OS splash. The radius went: the PNG's background *is* `--boot-brand`,
  so only the glyph is ever visible.

Verified in Chromium at 412×915: overlay `rgb(20, 100, 48)` full-viewport in both
schemes, `body` white/`#151A16` underneath, `theme-color` `#146430` during boot
and `#FFFFFF`/`#232924` after, `#boot` gone once mounted. Splash itself still
needs a device look — Android caches it at install, so it takes a reinstall.

## Landed: new app icons, a textless boot screen and a real `<html lang>`, 2026-08-26

The old icons were the full **SATOR** logo — wordmark, seed-and-gear device and a
tagline — declared in both manifests as `purpose: "maskable"` and nothing else.
Android crops a maskable icon to a circle of 80% of the canvas, so the wordmark
and the tagline were being eaten on every launcher, and because no entry declared
`purpose: "any"`, nothing had a plain icon to fall back on either. The tagline
would have been illegible at 48px regardless.

The replacement is a calculator with a seedling growing out of its top edge: body,
a cut-out display, four cut-out keys (`+` and `=` on `app/`, `+` and a gear on
`admin/`) and two grass blades breaking the rectangle's silhouette. It keeps the
concept of the very first favicon Samuel drew — the thing this product is *is* a
calculator for seed — and drops what killed it: twelve keys, an illustrated
plant, gradients, an inner frame and a small object floating on white.

Two decisions worth keeping. **The mark is compact on a flat field, not a
full-bleed scene**, because Android adaptive icons are a foreground and a
background layer and a single bleed composition fights that model; the broken
silhouette is also the only thing distinguishing it from every other rounded
rectangle on a home screen. **The two apps differ by field colour** — `#146430`
against `#151A16` — because at 48px the gear-versus-equals key is about four
pixels and nothing carried by detail survives.

Every candidate was measured rather than eyeballed: ink bounding box against the
safe circle, the maskable crop applied, then 48px and 32px. That is what caught
the shipped pair overflowing at 81.6% of canvas height against a 78% allowance,
decapitating the tall blade; it was corrected locally by rescaling, and the
backgrounds were snapped to the exact token hexes because the generator had
approximated them (`#125A28` for `#146430`).

Both manifests now carry four icon entries, an `any` pair beside the `maskable`
pair, pointing at the same files — legitimate here because the artwork is
full-bleed with all content inside the safe circle. `theme_color` and
`background_color` stayed `#ffffff` on purpose: `background_color` paints the
Android install splash, and the boot screen paints `--boot-bg: #FFFFFF` in light
mode, so a green splash would buy a green flash followed by a white one.
**Superseded** — see the handoff entry above; white made the icon's background
read as a circle on the splash, and the flash was solved instead.

The boot screen lost its `Carregando…` paragraph and the `aria-label` that
matched it. The interface ships in three languages and static markup can only
hardcode one, so the mark and the progress bar now carry the whole message and
the block is `aria-hidden` — it is a decorative placeholder React replaces, not
something worth announcing. `--boot-text` and `.boot-text` went with it.

That exposed a real bug next to it: **`<html lang>` was `pt-BR` permanently.**
Nothing ever set it, so an English or Spanish session told screen readers and
translation prompts the wrong language. The boot script now resolves it the same
way `detectLanguage()` does — stored key, then `navigator.language`, then a
fallback — and `LanguageProvider` keeps it current after a switch. Those two must
move together.

Consequence for deploys: the two apps' inline boot scripts are **no longer
byte-identical**, because each reads its own language storage key. They shared one
`sha256-` before; each `vercel.json` now pins its own, and `docs/SECURITY-REVIEW.md`
said otherwise until this entry. Both were re-pinned from `check:csp`'s output.

Also folded in while the file was open: `color-scheme` on the boot layer so UA
scrollbars and form controls match before Chakra loads, `format-detection` off
because iOS turns lot codes and SPV figures into `tel:` links, the standard
`mobile-web-app-capable` beside the Apple-prefixed one, and `rel="shortcut icon"`
replaced by plain `rel="icon"`.

Left undone deliberately: the seed on the mark is a circle rather than a teardrop
— invisible below about 128px, mildly unresolved at 512 — and 16px in the `.ico`
is a blur, which is the price of a calculator with four keys at that size. Both
want a vectorised master that does not exist yet.

## Landed: the light toast material is tinted, 2026-08-18

Samuel reported the glass banner looking solid in light mode and glassy in dark.
The recipe was the same in both; the material was `whiteAlpha.800`, and white at
any alpha composites to white over a white page — so the blur had nothing to
reveal. Rendering four alphas over a blank page produced four identical panels,
which is the proof: **lowering the alpha changes nothing.** Rendering the same
alphas over real content showed all of them bleeding through, including the
shipped one. His screenshot had simply caught the banner over empty page.

The light material is now `rgba(242, 245, 243, 0.7)` — gray.100 at 70%, tinted so
it reads as a material even over blank white, mirroring dark mode where the
banner is darker than its page. Title contrast 14.6:1, description 7.3:1,
both read off a rendered comparison at the time.

A literal, not `gray.100/70`: Chakra's opacity modifier resolves at style-prop
level, not inside a recipe, and a silent miss paints the banner transparent with
nothing in jsdom to catch it. `theme.test.ts` now pins the light value to an
`rgba(` that is not white, and was confirmed red against the old value.

Not yet seen in a browser on the real apps — only in an isolated render that
reproduces the recipe.

## Landed: revocation is durable, and the standalone button is gone, 2026-08-18

Version 5.0.0 — `POST /partnerbrands/{id}/revoke-sessions` is deleted, so the
route prefix moves to `/api/v5` and both frontends must redeploy with the API.

Samuel revoked a brand's sessions from the deployed `admin/`, and his phone,
signed in as that brand, kept working. Not stale cache — the expected behaviour of
what was there. Revocation deleted refresh tokens and pushed an SSE
`session_revoked` frame, and that frame is unnumbered, unpersisted and never
replayed, so it only ever reached a *live* stream. A backgrounded PWA, a dropped
mobile connection or a proxy idle-timeout meant it was never delivered, and
nothing told the client on reconnect. The documented fallback — "stopped by its
next failed refresh" — does not bite either, because the access token is stateless
and valid for its whole `JWT_EXPIRATION`, and an offline-first client rendering
from IndexedDB can go a long time making no request at all.

`partner_brands.sessions_revoked_at` (migration `00023`) is the durable half.
`RequireActivePartner` already ran a per-request brand query, so it now reads
`is_active` and the stamp together (`GetBrandSessionGuardByID`) and refuses any
token whose `iat` predates the stamp with **403 `sessions_revoked`**. 403, not
401, on purpose: `withRefresh` retries a 401 through the refresh endpoint and
swallows the failure as `SessionExpiredError`, which would have signed nobody out.
The stamp is written `date_trunc('second', NOW())` because a JWT `iat` is
second-precision — a sub-second stamp would kill the sign-in that follows the
revoke inside the same second, which is the lockout class of bug directly below.
A token carrying no `iat` fails closed.

`app/` handles the new code beside `partner_inactive` through one
`sessionEndingReason` helper, in both the partner re-sync and the `getMe` refresh.
And because an offline-first client may issue no request for hours,
`AuthProvider` now re-runs `getMe` when the document becomes visible — that is
what makes a phone picked up after the fact sign itself out.

The standalone revoke action is deleted — endpoint, service method, `admin/`
menu item, confirm dialog and ten i18n keys. It never made sense: a brand's code
is its only credential, so ending sessions without rotating the code just made
everyone retype the same four digits. The checkbox in the code-edit dialog, which
defaults to revoking, is now the whole surface.

## Landed: revoked sessions locked a brand out of its own code, 2026-08-18

Samuel hit this on the deploy: after staff revoked a brand's sessions, signing in
again with the same code either bounced straight back to sign-in or looked like it
never happened. Clearing the browser cache fixed it — which is the tell, because a
cache clear is also a full reload.

`revokedAt` is a `Date.now()` stamp that only ever moves forward and is never
cleared, and `AuthProvider`'s effect read it as a live condition rather than as a
signal: `if (!revokedAt || !brand) return`. Signing out set `brand` to null, so the
effect went quiet — until the next sign-in set a brand again, at which point the
same stale stamp tore the new session down. Both providers sit above the router in
`main.tsx`, so only a reload reset the state.

The effect now records each stamp before acting and ignores one it has already
handled. A revoke that arrives while signed out is consumed, not held against the
next session. The server side was never wrong: revocation deletes refresh tokens
and signals live SSE clients only — there is no persistent revoked-subject set, so
a re-login was always meant to succeed.

## Landed: BRS standards prefetch, 2026-08-18

Spec `docs/superpowers/specs/2026-08-18-brs-standards-prefetch-design.md`.

Selecting a BRS cultivar used to block on a live `GET /standards/brs`. Three
things were wrong, and the second is the one nobody had noticed:

- The fetch was network-first and only started *after* the user picked the
  cultivar, so the whole wait was in front of them.
- `resolveBrsBrand` returns the **session brand itself** when it holds the
  licence, so a licensed brand was paying a round trip for rows `/standards`
  had already cached. The client could not tell, because the licence was not on
  the auth response. It is now: `can_sell_brs`, required, not optional.
- The refetch effect in `useSpvCalculator` listened for the `partner_brands`
  entity, which **is not in `brandVisibleEntities`** — a brand session never
  receives it. The effect was dead, and its jsdom test passed only because the
  test injected the event itself. Deleted.

What replaced it: `StandardsProvider` above the router owns both standards lists
and prefetches the BRS one at boot for unlicensed brands only, collapsing the two
independent bootstraps `useStandards` used to run (calculator and cultivar list).
Licence changes reach live sessions through a new `session_refresh` control
frame rather than by widening the visible-entity allowlist — a brand is reachable
with a guessed four-digit code, so it must not observe brand-management activity.
`usePdfWatermark` got the same short-circuit, but note its shape: it synthesises
the resolved brand from the session rather than falling through to the non-BRS
path, because `brsUnavailable` disables Generate whenever `brsWatermarkData` is
null and `GeneratePDFDialog` names `brsBrand.name` in the licence warning.

Verified end to end against a real API and Postgres, not just jsdom: the login
payload carries the flag, a staff licence flip lands on `/auth/brand/me`, and the
brand's SSE stream receives exactly one `session_refresh` frame and no
`partner_brands` event.

Confirmed in Chromium on 2026-08-18, against a seeded local stack with a licensed
brand (`1111`, default BRS holder) and an unlicensed one (`2222`). Signing in and
selecting a BRS cultivar, the licensed brand issued zero `/standards/brs` and zero
`/brs-brand` requests and offered its own standard in the dropdown; the unlicensed
brand issued exactly one `/standards/brs`, at boot, before any cultivar was picked.
One trap for whoever repeats it: `/standards/brs` as a substring also matches
Vite's dev request for `standards/brsApi.ts`, so count API requests only.

## Verification techniques that actually work here

- **Browser:** Chromium through the `playwright-chromium` skill; install builds
  via the driver's own CLI, never `npx playwright install`. A Playwright
  *element* screenshot clips at the scroll container, so a half-painted canvas in
  one is an artifact, not a bug.
- **PDFs:** dump the bytes and render with `pdftoppm` rather than trusting the
  in-app viewer.
- **Service workers:** a real Android device is the only honest test. Serve a
  built `dist/` over `adb reverse` (localhost is a secure context, so the worker
  is real), attach with `adb forward tcp:9222 localabstract:chrome_devtools_remote`
  plus Playwright's `connectOverCDP`, and use CDP `ServiceWorker.stopWorker` to
  reproduce the stopped-worker condition on demand.
- **Animation smoothness:** eyes are not evidence. Over the same CDP attach, run
  `Tracing.start` with `disabled-by-default-devtools.timeline.frame`, `cc`, `gpu`
  and `viz`, mark each open with `performance.mark`, then count
  `PipelineReporter` states (`STATE_DROPPED`) and `RenderSurfaceReasonCount` per
  open. Attach only to a page id that appeared after start, or a swipe-away kills
  the run; injecting CSS with `page.addStyleTag` A/B-tests a fix without a deploy.

## Why three theme rules read the way they do

`CLAUDE.md` states these as bare rules; the reasons are here.

- **Boot styles must stay inside `@layer boot`.** Unlayered CSS outranks *every*
  cascade layer, so an unlayered boot rule froze `body`'s background at whatever
  `data-boot` was at load time and no theme could move it afterwards.
  `theme.test.ts` pins the layer.
- **`gray` is declared in `tokens.ts`, not inherited from Chakra.** Both ramps are
  OKLCH at hue 150; Chakra's default Zinc is hue 286, which reads visibly cold
  beside them. Reasoning and the measured comparison:
  `docs/superpowers/specs/2026-08-03-palette-revision-design.md`.
- **`size="full"` is not a full-screen dialog.** `theme/recipes.ts`'s dialog
  `base` sets positioner `pt` 10vh/20vh, 4-unit side padding and `maxH`
  `calc(80vh - 2rem)`/`76vh`, and that beats the size variant. Set the geometry
  explicitly on positioner *and* content — `PdfPreviewDialog.tsx` is the worked
  example.

`development` is pushed to `origin/development`. *(Superseded 2026-08-28: `main`
no longer sits at `0eb8c4f` — it carries `development`'s tree and is the deploy
branch. See the 2026-08-28 entry. Never merge or push unasked either way.)*

**Pushing now has consequences it did not have before.** Railway auto-deploys,
so a migration reaching `origin/development` applies against whatever database
that service points at, and it applies before any human looks at it. Settle the
environment variables and any data backfill a migration depends on *before* the
push, not after.

## Program: navigation and design system

Spec: `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md`
— seven phases, approved 2026-08-02, assumes no prior conversation context.

Order: P0 BRS restricted-sell · P1 bug fixes · P2 token foundation ·
P3 shell + adaptive nav · P4 AccountMenu · P4.5 Lucide → Material Symbols ·
P5 component sweep · P6 comparison rework. P5–P6 plans are authored just before
each phase.

P0, P1, P2, P2.5 (visual foundation), P3 and P4 are all landed on `development`.
P4 ran all 13 tasks via subagent-driven-development plus a final whole-branch
review; its browser verification lives in the `## Outcome` section of
`specs/2026-08-07-navigation-p4-account-menu-design.md`, which is the authority
on what was checked and at which widths.

Four P4 defects surfaced only in a browser, after every jsdom suite was green.
Treat that as the standing expectation for this area, not a one-off:

- Chakra 3.33 moved the drawer/dialog backdrop's z-index onto a var that zag
  syncs from the *content*, so a `positioner: { zIndex: "modal" }` override left
  the backdrop above the panel and blurred it.
- `app/`'s Suporte row opened the feedback dialog in the same tick it closed the
  surface, so both sat on Ark's dismissable-layer stack and the closing
  surface's outgoing focus dismissed the dialog before it painted.
- Returning to the account panel's root pane *pushed* a third history entry, so
  back went forward into the pane just left.
- `Popover.Trigger asChild` wrapping the real button in a `<div>` made zag's
  focus-restore a silent no-op.

All four are fixed.

## In flight: the partner-status/species batch

`plans/2026-08-08-partner-status-species-and-fixes.md` — eleven tasks plus three
added mid-batch from Samuel's own browser findings.

Landed: machine-readable error `code` on API error responses; partner
deactivation ending every brand session, not just the presented refresh token;
`admin/` partner status legibility and a responsive active/inactive toggle;
`app/` keeping the standard select focusable while BRS standards load; `app/`
forcing sign-out with a `/sign-in` banner when its partner is deactivated; the
cultivar `species` field end to end in `api/`; `app/`'s footer/nav-bar gap and
AccountPanel logo plate; `admin/`'s header page actions collapsing to icon
triggers below `md`.

Also landed since: `admin/` species editing and the genus filter
(`CultivarDialog`, `CultivarsTable`), and `app/`'s genus-grouped cultivar select
(`SPVCalculator` passes `cultivarGroups` to `FormSelect`, whose subheader was
then reshaped in P5b).

Open: the whole-branch browser pass.

Version 3.1.0 — the species column is additive and nullable, so no API major
bump and no forced frontend redeploy.

### History note

`351e6ac` ("feat(api): add a species field") also contains
`app/src/features/auth/components/SignIn.tsx`, swept in from the shared index by
a subagent's broad `git add`. `71a4288` then reverted that file believing it was
uncommitted work; it was reviewed Task 4 work, restored in `9d823c4`. Content on
`development` is correct; only the attribution is wrong. Worth one reword/squash
pass at branch finish if clean history is wanted.

## In flight: browser-found fixes, 2026-08-09

From Samuel's own device screenshots, all fixed on `development`:

- `admin/`'s 52px header dropped the brand block below `md` (M3 top app bar:
  page title left, actions right) — name + version + shield no longer fight
  the title and three actions on a 360px viewport.
- The account surface's trigger was passed to `Popover.Trigger asChild`, which
  clones it and hands the id/ref/onClick down as props — `ProfileLink` and
  `AccountFooterRow` dropped them, so the sidebar account row (and the header
  avatar between `md` and `lg`) opened nothing. Both now spread. Sign out is
  back as its own icon button at the right of the sidebar footer row.
- Every `NativeSelect` in `admin/` is now one `AppSelect`
  (`components/ui/AppSelect.tsx`), a Chakra Select mirroring `app/`'s
  `FormSelect`: Android was rendering the OS picker sheet in its own palette.
  It portals its listbox (a Dialog's `overflow: auto` clipped it) and carries a
  sentinel empty item so a filter can go back to "all".
- Group headers in both selects are tinted, uppercase and sticky — the muted
  line read as one more option.
- `app/`'s page content gets bottom padding so the footer border stops reading
  as a hairline under the last card; theme/language rows in both account panels
  carry icons like Suporte does.
- Standards gained a search over the cross-brand list, and Partners/Brands'
  create buttons use the `primary` token instead of a hardcoded `pasture.500`
  — page actions are now search, filter, create in that order everywhere, with
  slots simply omitted where they have no data.

Verified in a browser at 1440x900 and 360x780 against the full stack.

### PWA updates now prompt instead of silently not landing

Both apps registered a Workbox worker with `skipWaiting`/`clientsClaim` and
`registerType: 'autoUpdate'`, so a deploy needed two refreshes to show: the
first was still served by the outgoing worker's precached `index.html`. Both
now use `registerType: 'prompt'` with `injectRegister: null` and register
through their own `src/lib/pwa.ts`, which polls hourly and on tab focus and
raises a toast with an "update" action. **The `controllerchange` reload this
originally relied on never fires** — `clientsClaim` is `false`, so a worker that
skips waiting does not claim the open page. `app/` was rewritten to wait for
`activated` and reload explicitly; `admin/` kept the original and did nothing at
all until 2026-08-16. See the update bullets under `## Open debt`.

## Landed: P4.5, Lucide → Material

Done 2026-08-09 per `plans/2026-08-08-p4.5-material-icon-sweep.md`. Delivery is
`react-icons/md`, already a dependency of both apps — no new package, no build
plugin, no icon font (a 200KB+ variable font on an offline-first PWA means
precaching it and eating FOIT/FOUT on a boot screen that already hand-duplicates
the palette). 49 glyphs, not the 45 the plan listed: `LuFilter`, `LuUser`,
`LuSunMoon` and `LuLanguages` landed after it was approved and are mapped in the
same table.

What decided it: Lucide has no pasture glyph, and Sator's cultivars are forage
grasses — `LuSprout` is a germinating seedling, `LuWheat` a cereal head.
Material has `grass`.

The fill axis is now real. `NavItem` carries `icon` (outlined) and `iconActive`
(filled); `app/`'s bar, rail and drawer and `admin/`'s mobile nav and sidebar
pick by active state, and each has a test comparing rendered path geometry
(`src/test/glyph.tsx`, duplicated per app) — filled and outlined share size,
colour and role, so the drawn path is the only thing a test can assert on. The
sliding pill stays; the fill supplements it.

Sizes were deliberately left alone. Material sits on a 24dp grid and reads
heavier than Lucide's 2px stroke at the same nominal size; retuning is P5's job.
`MdStraighten` at the sidebar's 18px reads a little like a battery — worth one
look during P5 rather than a drive-by third glyph now.

## P5, component sweep and screen migration

Spec: `specs/2026-08-09-navigation-p5-component-sweep-design.md`, approved
2026-08-09. Its brief is `specs/2026-08-03-visual-direction-design.md`.

P5 is an *adoption* phase, not a style debate: P2/P2.5 shipped the tokens and
almost nothing consumes them (108 legacy radius call sites against 19 new, 194
raw `fontSize` against 46 `textStyle`). Three sub-phases — P5a foundations
(one cleanup task, five primitives, per-app density recipes), P5b `app/`
screens one at a time with a Chromium approval gate per screen, P5c `admin/`
screens with its plan authored after P5b lands.

`DataTable` and `Sheet` are out of scope by decision, not deferred.

### Landed: P5a, foundations

Done 2026-08-09 per `plans/2026-08-09-p5a-foundations.md`, all 13 tasks on
`development`. **P5a built the primitives; it migrated no screen onto them.**
Not one of the five has a call site yet — "the primitives exist" is not "the
screens are migrated", and the screen work is exactly what P5b and P5c are.

The Chakra version skew the spec listed as a P5c precondition was cleared first,
before any plan task: both apps are now pinned to `3.36.1` exactly. The old
carets (`^3.31.0` / `^3.33.0`) let each app resolve a different version under
`npm ci`, which the byte-identical token guard structurally cannot detect.

Cleanup: `ColorModeButton` deleted from both apps and `ScrollToTopButton`
outright, one stray Sidebar fragment unwrapped; `app/`'s AccountPanel now
reports a clipboard failure instead of toasting success unconditionally and
cleans up its timer on unmount; `admin/` mounts `MotionConfig
reducedMotion="user"`; `admin/`'s `components/layout` → `AccountSurface` →
`features/auth` → `ProfilePage` cycle is broken at the `ProfilePage` end, and
the same back edge in `UsersTable.tsx`; nine shell-nested `minH="100vh"` became
`minH="full"` across seven files.

Foundations: `recipes.ts` in both apps now reads the `control`/`surface` radii
instead of Chakra's legacy keys, and each app has its own `src/theme/density.ts`.
`density.ts` and `recipes.ts` are per-app and deliberately **outside** the CI
byte-identical guard; `tokens.ts`, `semantic.ts`, `springs.ts` and
`theme.test.ts` are inside it and all four `diff` clean.

Primitives, each with tests: `EmptyState`, `ErrorState`, `LoadingState` and
`FormField` in **both** apps; `MetricRow` in **`app/` only**. `MetricRow` is
app-only by design — `admin/` has no metric surface, and a primitive with no
consumer is the dead-token problem P5 exists to fix. It is the first consumer of
the `metric` textStyle.

`LoadingSpinner` stays for full-app boot, before any layout is known. In `app/`
that is now its only remaining use, in `GuestRoute` and `ProtectedRoute`. In
`admin/` those two plus five grid call sites (`CultivarsTable`, `PartnersGrid`,
`BrandsGrid`, `StandardsPage`, `UsersTable`) that move to `LoadingState` in P5c,
screen by screen.

Verified 2026-08-09: `app/` 38 files / 217 tests, `admin/` 28 / 178, tsc and
build clean in both, `app/` lint at its two known `AuthProvider.tsx` warnings.
**That is jsdom and build green only — nothing in P5a has been opened in a
browser.** These are non-visual primitives with no live call sites, so the risk
is low, but per `CLAUDE.md` jsdom green is not evidence, and the browser gate is
owed to P5b/P5c.

### Landed: P5b, `app/` screens

Done 2026-08-09 per `plans/2026-08-09-p5b-app-screen-migration.md`, all 10 tasks
on `development`, one commit per unit. Every screen, dialog and shell component
in `app/` now reads the token vocabulary: `/legal/:document`, `AcceptTerms`,
`/sign-in`, `/cultivars`, `/comparison`, `/`, and the overlays-and-shell unit
(feedback, PDF generate/preview, `AccountPanel`, `AccountSurface`, header,
footer, the three navigation variants, `PartnerBanner`).

The guard is `app/scripts/check-migrated-tokens.mjs` plus the
`app/scripts/migrated-files.json` allowlist, run as `npm run check:tokens`: it
rejects raw `fontSize`, legacy and raw-px radii, off-scale spacing and
directional radius shorthands, but only inside listed files. The allowlist was 25
files at the end of P5b — every screen in `app/`, plus `FormSelect`, the one
shared control P5b reshaped rather than merely token-migrated — and is 31 now,
after P6 and P6.1 added the comparison and PDF surfaces. **Keep the mechanism**;
a repo-wide version would still fail against unmigrated files.

Decisions taken inside the phase: `CultivarDetails` was **not** split (~430
lines, no split reduced anything); the calculator's single `metric` headline is
the SPV result; a modal overlay counts as its own four-role surface, separate
from the screen hosting it. Two tokens were added to both apps behind the
byte-identical guard — `sheet` (28px, M3's bottom-sheet corner) and the
`logoPlate` colour role for the fixed-ink partner logos.

Browser findings, all from Samuel on a real phone after jsdom was green — the
fifth, sixth and seventh of the pattern `CLAUDE.md` warns about, after P4's
four:

- The nav indicator rendered square. `motion` rewrites `borderRadius` inline on
  every layout-projection frame and parses it as a number, so the
  `var(--chakra-radii-indicator)` it was given read as 0. `NavigationIndicator`
  now resolves the token through `useToken` to its px value.
- The select's sticky genus band let scrolled options paint through it. Band and
  items are now explicitly stacked (`zIndex` 2 against 0).
- The header title sat a type step below the card titles beneath it. Task 9 had
  moved it from `<Heading size>` to `cardTitle`; it is `sectionTitle` now. Unlike
  the other two this one was assertable in jsdom — no test asserted it.

Follow-ups after P5b closed, all from Samuel on a real device, all committed:

- The select's genus subheader was reshaped to M3's list subheader — options
  were `py={1}` (~30px, under the 44px target) and are now `minH` `density.control`;
  label and option text both sit at 12px, with the band bleeding past the menu's
  own inset so its divider runs edge to edge; type went from 700/0.08em in
  `text` to 600/0.06em in `muted`; fill is `surfaceContainer.low`, one tonal
  step, after `surface` proved too hard to spot a genus in and
  `surfaceContainer.high` too heavy.
- The comparison destination reads as a balance (`MdBalance`/`MdOutlineBalance`)
  rather than columns, in the nav and in `ComparisonPage`'s `EmptyState`.
- The footer's partner logos share **one** plate instead of one each — two
  light patches of different widths in a dark footer read as a defect. The
  divider on it uses the new `onLogoPlate` role. **The real cure is artwork:**
  dark-mode logo variants from MHM and Basso would remove the plate entirely.

Still owed:

- ~~**The `GeneratePDFDialog` → `PdfPreviewDialog` same-tick handoff was not
  driven in a browser**~~ — driven 2026-08-16 in Chromium at 1440 against the
  full stack, incidentally, during the CSP verification: a real brand session
  and a completed calculation, generate closing its dialog and the preview
  opening in the same tick, pages rendered. It survives the dismissable-layer
  stack.
- The Task 9 screenshot gate (390/1440 × light/dark of each dialog, the account
  panel, and the nav in bar/rail/drawer) was not produced for the same reason.
- ~~`src/theme/recipes.ts`'s t-shirt `fontSize` values~~ — done in P5c Task 4,
  in both apps.
- ~~`admin/`'s `AppSelect` subheader~~ — mirrored onto the `app/` shape the same
  day it was found. Its options are on `admin/`'s own `density.control` (36px),
  not `app/`'s 48px; its type moved onto `textStyle="label"` in P5c.
- ~~`Header.tsx` and `AccountPanel.tsx`'s raw grey plates~~ — the role kept its
  `logoPlate` name (P5c Task 3) and is adopted in `PartnersGrid`/`BrandsGrid`;
  the two account avatars are not uploaded brand art and read
  `primaryContainer` and `surfaceContainer` instead.
- ~~P5c has no plan yet~~ — written and executed, see below.

## Landed: P5c, `admin/` screens

Plan: `plans/2026-08-14-p5c-admin-screen-migration.md`, all 14 tasks on
`development`, one commit per unit. Every screen, dialog and shell component in
`admin/` now reads the token vocabulary, and `admin/scripts/check-migrated-tokens.mjs`
guards it through `npm run check:tokens` against a 41-file allowlist — the same
mechanism `app/` uses, deliberately not a repo-wide check.

What shipped, beyond the mechanical migration:

- `admin/`'s test harness is wrapped in `LanguageProvider` (Task 1), which
  unblocked every i18n-sensitive assertion in the nine screen units.
- `AuthCard` was extracted from six-fold repetition across the out-of-shell
  pages; the legal screen got one `h1` and a real heading hierarchy.
- The users screen's fourteen surviving raw ramp steps went onto roles — hand-picked
  scale steps are a repeat review finding in this app.
- `LoadingState` replaced the five remaining grid `LoadingSpinner` call sites.
  `LoadingSpinner` survives only in `GuestRoute` and `ProtectedRoute`, before any
  layout is known, exactly as in `app/`.
- `ProfilePage` was **not** split (642 lines): its three blocks all thread the
  same `user`, `update` and `refetchUser`, so extracting them adds prop drilling
  without reducing what a reader holds. Its identity band was a hand-picked
  `pasture.600/700` gradient with `whiteAlpha` text and now reads
  `primaryContainer`/`onPrimaryContainer`; the danger zone is outlined rather
  than filled, because `dangerContainer` in dark resolves to a saturated
  `danger.800` slab for a section that is always on screen. Sign out sits
  outside the account rows group (`data-account-rows`), matching `app/`.
- `NavigationIndicator` in `admin/` now mirrors `app/`'s: it takes a radii token
  name and resolves it with `useToken` before handing it to `motion`.
  `MobileNav`'s `borderRadius="16px"` was the P5b defect's *workaround*, not its
  fix. The `indicator` token measures exactly 16px, so nothing moved visually.
- The header's page title is an `h1` at `sectionTitle`; it was `cardTitle`, the
  same step-too-small slip `app/` shipped in P5b. `Header.test.tsx` pins the
  resolved size against the real system, not `defaultSystem`, and was checked
  red against `cardTitle` before being kept.

Browser gates ran in Chromium against a temporary fixture harness
(`admin/gate.html` + `src/gate.tsx`, never committed, deleted once Samuel
approved the gates on 2026-08-15):
390/1440 light and dark for the profile page and its three dialogs, with the
password meter driven through all four steps, and 390/768/1024/1440 light and
dark for the shell, including the header's collapsing action overlay and the
sidebar's account surface.

Two defects Samuel found on a real device during the phase, both fixed: the
standards row's "shared with" badge painted its full brand list at `nowrap` and
ran under the PMS chip (and under the wider Confirm button once delete was
armed); the PMS grid's table carried a hard 360px min width against a ~264px
dialog body and clipped the value input off the right edge. The delete button
also had no accessible name outside its armed state.

Still owed from P5c:

- ~~`admin/src/components/common/WorkInProgress.tsx`~~ — deleted with its barrel
  line in `271b318`.
- `MdStraighten` was looked at per spec §6: at the sidebar's 18px it still reads
  a little like a battery, but at the mobile bar's 24px it reads as a ruler.
  Left alone rather than swapped for a third glyph or resized in one place only.

P5c does **not** touch the two P5b items above. The
`GeneratePDFDialog` → `PdfPreviewDialog` handoff has since been driven in a
browser (see P5b's list); the P5b Task 9 screenshot gate is still open.

## Landed: P6, comparison rework

Spec `docs/superpowers/specs/2026-08-15-p6-comparison-rework-design.md`.
Nine commits, `3d7d61f`..`HEAD`.

`/comparison` was a list of calculation cards; it is now a two-product sales
argument: subject chips, a verdict headline with three hero deltas and an
optional hectare projection, eight indicator rows, a generated report, and the
two original cards behind a collapsed disclosure.

**Rounding left the calculation.** `calculateResults` used to `Math.round` four
counts before storing them, so any percentage derived from displayed numbers
was not the true one. `computeRawResults` was extracted from its body, the
rounding moved to the views (`SPVResult.tsx`, `ComparisonCard.tsx`,
`lib/pdf/pdf.ts`, all via `toDisplayFormat(..., 0, 1)`), and `Result` now holds
full precision — including strings like `40.400000000000006` in
`sessionStorage`. `formatValue`/`formatCurrency`/`toDisplayFormat` also gained
null/undefined guards: a snapshot missing a field used to crash the card.

**Rules worth keeping in mind:**
- Every metric recomputes from the snapshot's `form` plus its stored
  `result.pms`. `getPMS` is unreachable there — the snapshot carries no
  standards list, which is why `result.pms` exists.
- Comparison is on the m² basis, which is spacing-free in `calculateResults`,
  so broadcast vs inline is valid. The two per-linear-metre rows appear only
  when **both** entries are inline; the "different methods" note keys on
  `metrics.methodsDiffer`, not on the absence of those rows (the browser gate
  caught that: two broadcast entries were being told their methods differed).
- Only the winner is marked — tint, arrow, percentage and the word "melhor".
  The other side stays plain: both entries can be Sator cultivars, and the
  redundant text keeps the signal under colour blindness or grayscale print.
- The `pvsAdvantage`/`plantsAdvantage` indicators exist in the metrics but are
  filtered out of the dashboard: they restated the PVS/m² and plants/m² rows
  verbatim, two rows above.
- `ComparisonDetails` needs **both** `lazyMount` and `unmountOnExit` on
  `Collapsible.Root`. With neither, the collapsed cards are in the DOM, merely
  hidden; with only `unmountOnExit` they still render on first paint.

**Deliberately not built:** the brief's `md`-and-up `Table` variant. The
stacked pair reads at every width, and pulling in Chakra's `Table` (unused
elsewhere in `app/`) buys layout, not comprehension. The page is capped at
`maxW="900px"` instead — past that the two value cells stop reading as a pair.

**Accepted risk:** `formatCurrency` prints `US$` on the same unconverted number
outside Portuguese, so the area projection and the report assert an exchange
rate nobody applied in `en`/`es`. Pre-existing app-wide behaviour, one-place
fix in `utils/formatting.ts` when real currency support matters.

**Browser gate:** Chromium at 390 and 1440, light and dark. Measured: no
horizontal overflow at any of the four, exactly one marked cell per row, hero
order cost/1 000 → plants/ha → PVS/m², area projection appearing only on a
positive number, disclosure holding 0 cards closed and 2 open, linear rows
present for an inline pair and absent for a mixed one, and the single-entry
state showing the hint with the disclosure open. The temporary
`app/gate.html` + `app/src/gate.tsx` harness was deleted afterwards.

**Still owed:** nothing from P6 itself. `ComparisonPage` is a static import in
`App.tsx`, not a lazy route, so there is no chunk to verify in `dist/assets/` —
the plan's step assuming one was wrong.

## Landed: P6.1, attribution, full-screen preview, comparison export

Five commits, `cf451ac`..`4eb1caa`, from a screenshot review of the shipped
P6 screen. Not planned in advance; each item was a defect or a stated request.

**Every figure now names its owner.** The indicator cells held two bare
numbers and the only surface naming A and B scrolls away above them. Cells and
hero deltas carry the label, and `features/calculator/utils/entryLabel.ts` is the
single place that builds it — cultivar *and* standard, because two entries of the
same cultivar under different padrões read identically without it.

**Mixed plantation methods were already correct.** `computeRawResults` derives
the per-m² figures without touching `plantationLineSpacing`, the linear rows
are pushed only when both sides are inline, and `methodsDiffer` drives the
basis note. Verified, not changed.

**The PDF preview is full screen.** `size="full"` does not work in this app:
`theme/recipes.ts`'s dialog `base` sets a 10vh top inset, 4-unit side padding
and a 76vh height cap, and base beat the size variant — measured 358×844 at
x=16, y=84. The geometry is set explicitly on the positioner and content
instead. Page canvases cap at 820px, pages are separated, and sharing is the
only solid button on the screen.

**`Dialog.CloseTrigger` renders an empty square** when given no child. It was
bare in both PDF dialogs; both now wrap a real `CloseButton`. Worth checking
before adding a third.

**The comparison exports as a PDF.** `lib/pdf/comparisonPdf.ts` renders the
same argument in the same order as the screen, through the chrome every report
already wears — which moved to `lib/pdf/chrome.ts` so the two builders cannot
drift. `features/calculator/hooks/usePdfWatermark.ts` holds the licensed-brand rules for
both surfaces: one BRS cultivar on either side puts the whole document under
them. `comparisonFormat.ts` moved from `features/calculator/components/` to
`features/calculator/utils/` because `lib/` must not import a components
directory.

**Browser gate.** The PDF was dumped from Chromium and rendered with poppler
rather than trusted to the in-app viewer — two pages, watermark, footer,
correct method labels, spacing row only for the inline entry, winner cell
tinted. Two lessons: a Playwright *element* screenshot clips at the scroll
container, so a half-painted canvas in a screenshot is an artifact, not a
defect; and the viewer's `ResizeObserver` was never constructed at all,
because Ark portals dialog content a commit after `open` flips and an effect
keyed on `open` found the ref still null. Measured: container 390 → 788 with
the canvas stuck at 390. A callback ref fixes it. **jsdom passed that whole
time** — the stub only proved the wiring it stubbed.

**Still owed:** the export dialog has only been exercised in jsdom; its real
path (`useCultivars`, `useAuth`, a live brand logo) has never run in a browser,
so a BRS comparison's watermark is unproven end to end.

## Landed: cultivar detail text in three languages

**Superseded in 5.30.0:** the details remodel removed the free text, DeepL, the
`internal/translation` package and `backfill-translations`. The columns stay until
the cleanup migration. Kept below as history.

`plans/2026-08-01-cultivar-details-i18n.md`, all six tasks, `d581e33`..`a109c09`.
The plan was listed here as parked; it was executed anyway on 2026-08-15, so
treat the section below as the record rather than the plan file.

The two free-text fields on `cultivar_details` — `growth_form` and `usage` —
are now stored per locale. Migration `00021` renames the old columns to
`*_pt` and adds `*_en`, `*_es` and a `*_source_lang` (`NOT NULL DEFAULT 'pt'`,
CHECK-constrained to the three locales). Existing rows are therefore correct
Portuguese with empty EN/ES until the backfill runs.

**The source language is stored because the admin form edits the original
words, not a translation of them.** `admin/`'s `DetailsForm` loads
`source_lang`'s text; `app/`'s `CultivarDetails` renders the viewer's language
via `localizedText()` (`features/cultivars/types/cultivarDetails.ts`), which
falls back to the source locale for a row mid-backfill and treats a bare string
as a pre-feature IndexedDB record — always Portuguese, per the convention those
rows were written under. It is the only consumer of either field in `app/`.

**Translation is DeepL, called before the transaction opens.** `internal/
translation` holds the client and `Localize`, the policy: the first call
(to EN) doubles as language detection, since DeepL reports the source on the
same response, so a two-locale fill costs two requests and no detection call.
A source DeepL reports that has no column here is parked in PT. `localizeDetails`
in `internal/cultivar/service.go` is split out of the service precisely so it is
testable without a database, and both callers run it **before** `s.db.Begin` —
a pgx transaction held open across an external HTTP call pins a pool connection
for the round-trip. A nil field pointer stays nil so `COALESCE` leaves the
columns alone; a non-nil empty string clears them and makes no network call.
A failed translation fails the save with `ErrTranslationFailed` → 502.

**Backfill is `api backfill-translations`**, a subcommand of the same binary
(`--dry-run` supported), not a separate program. It skips every row that
already has translations, logs and counts per-field failures rather than
aborting, and leaves failures for the next run. With `DEEPL_API_KEY` unset it
logs a warning and does nothing.

Config: `DEEPL_API_KEY`, `DEEPL_BASE_URL` and a timeout, all in `example.env`.
**Free keys only authenticate against `api-free.deepl.com` and paid keys only
against `api.deepl.com`; the wrong host returns 403**, which is why the base
URL is configurable at all.

**Exercised against the real DeepL API on 2026-08-16** (reported by Samuel): a
real key, a real save, and `backfill-translations` run against the database.
Translation and the backfill both worked. The automated tests still all fake the
`Translator`, so the auth-host rule and the live request path rest on that one
run rather than on CI.

## Landed: login telemetry, 2026-08-16

`plans/2026-08-01-login-analytics.md`, Tasks 1-10, one commit per task.

Every `partner_brand` login writes a `login_analytics_events` row: IP,
approximate geo, browser, OS, device type and the browser's timezone (sent by
`app/` on the login request). Recording is best-effort and post-commit — a
failure there must never fail a login that already succeeded. `admin/`'s brands
grid shows a labelled active-session count per brand and opens a breakdown
dialog; below `sm` the five-column table becomes stacked rows, which a Chromium
gate at 390 caught.

Geo comes from `internal/geoip`: a MaxMind GeoLite2 database downloaded at
startup and refreshed weekly, read locally with `geoip2-golang/v2`. Private,
loopback and CGNAT addresses short-circuit to empty rather than erroring, so
behind a proxy `TRUST_PROXY_HEADERS=true` is what makes any of it resolve.

Three things the plan got wrong and the tree settled: sqlc emits `*string`, not
`pgtype.Text`; `geoip2-golang/v2` takes `netip.Addr` and a `Names` struct, not
v1's `net.IP` and map; and four `NewPartnerAuthService` call sites in
`handler_test.go` the plan never listed.

Task 11 (legal) is done as a content update, **not** as the per-app split the
plan describes: the privacy policy's automatic-collection section now lists
device type and timezone, a new §4.1 states that login records are retained
historically for aggregate per-brand statistics and that geo is resolved locally
from a downloaded MaxMind database, the vendor list names Resend and MaxMind and
scopes Vercel Analytics to `app/`, and `LEGAL_VERSION` is `2026-08-16` in both
apps. Splitting each document per app is still open.

## Landed: real-device fixes, 2026-08-16

All from Samuel's own phone, and all invisible to DevTools device emulation:

- **Pull-to-refresh ate the sheet drag.** `overscroll-behavior-y: none` on
  `html, body` in `app/`'s theme.
- **The sheet only dragged from its header.** The non-passive `touchmove` that
  holds the gesture hung off a plain `useRef` on portalled `Drawer.Content`, so
  the effect ran once against `null` and never again — no listener, and the
  browser won every gesture over the body. State-backed callback ref now. The
  header worked only because `touch-action: none` there needs no `preventDefault`.
- **Releasing into a dismissal zeroed the drag offset first**, snapping the sheet
  back to full height for a frame before the close animation. The offset is held
  until the sheet unmounts.
- **The update button reloaded on a 3s timer** regardless of the worker. When the
  handover missed that window the page came back on the old precache, found the
  same build waiting and re-offered it — a loop that looked like an update and
  changed nothing until the cache was cleared by hand. It now waits for
  `installed`, posts `SKIP_WAITING`, and reloads only on `activated`; a failed
  handover keeps the prompt instead of faking a refresh. Verified end to end in
  Chromium against a real generated worker and a published second build.
- **The sheet closed but never followed the finger.** Not a CSS or transform
  problem, as first assumed: Ark hands `Drawer.Content` a freshly composed ref
  on every render, React detaches and reattaches it, and the callback ref
  treated that `null` as an unmount and reset `dragY` — once per pointermove.
  The ref now ignores `null`, and the held-open offset is cleared on the
  reopening edge instead, adjusted during render rather than in an effect.
  Measured in Chromium through a throwaway harness: `rectTop` 16 → 36 → 76 →
  136 tracking the pointer 1:1, transform on `Drawer.Content` and on an inner
  wrapper both work, so no structural change was needed.
- **Geo resolved to nothing on Railway** — not the proxy header. The image runs
  as `appuser` in a root-owned `/app`, so the startup download died on
  `mkdir geoip: permission denied`. The `Dockerfile` creates and chowns the
  directory; verified by probing the built image.
- **The two report dialogs' headers had drifted.** The comparison one lost the
  badge icon and the "not stored" tooltip the calculator's carries, though both
  ask for the same two fields under the same promise. One
  `ClientDataHeader.tsx` is now the header for both, so they cannot drift again.
- **Changing a brand's code did not sign anyone out.** `UpdatePartnerBrand` now
  deletes that brand's refresh tokens in the same transaction when the code
  actually changes, covered by integration tests against real Postgres.

## Landed: `injectManifest`, 2026-08-16

Both apps now build their service worker from a hand-written `src/sw.ts` instead
of Workbox's `generateSW`. The point is one line: the `message` listener is
attached synchronously at the top of the file, so a worker Android has stopped
restarts and receives `SKIP_WAITING`. `generateSW` put that listener inside the
async `define(["./workbox-…"], …)` callback, which a stopped worker never
reaches — the defect recorded above. `pwa.ts` is untouched, still byte-identical
across the two apps, and `discardAndReload()` and its tests stay as the last
resort.

- **The two `sw.ts` are byte-identical**, which means `admin/` gained `app/`'s
  runtime-caching rules (API `NetworkFirst`, fonts/images `CacheFirst`, scripts
  and styles `StaleWhileRevalidate`). That is a deliberate behaviour change,
  chosen over a gated single file or two divergent workers. What stayed per-app
  is the precache `globPatterns`, which live in each `vite.config.ts`: `app/`
  precaches everything, `admin/` still only `index.html` plus icons.
- The API route's origin now comes from `import.meta.env.VITE_API_BASE` read
  inside `sw.ts`. The old "self-contained RegExp literal" rule existed because
  `generateSW` serialized `urlPattern` functions through `toString()`; under
  `injectManifest` the worker is really bundled and the plugin passes `envDir`
  and `envPrefix` through to that build, so the workaround is gone.
- **`sw.ts` needs the `WebWorker` lib, which cannot share a program with `DOM`.**
  Each app has a `tsconfig.worker.json` referenced from its solution
  `tsconfig.json`, and `tsconfig.app.json` excludes `src/sw.ts`. So
  `tsc --noEmit -p tsconfig.app.json` does *not* check the worker — `npm run
  build` (`tsc -b`) does.
- `rollupFormat` is left at the plugin's `es` default and the built `sw.js`
  contains **zero** `import`/`export` statements (workbox is bundled,
  `inlineDynamicImports` is on), so it still registers as a classic script and
  `pwa.ts`'s `register(SW_URL, { scope: '/' })` needs no `{ type: 'module' }`.
  A top-level import in `sw.ts` would break that silently, on devices only, so
  `npm run check:sw` now asserts it after every build — along with the presence
  of a `SKIP_WAITING` handler. Both failure modes were confirmed red before the
  check was wired into CI.
- `workbox-{precaching,routing,strategies,expiration,cacheable-response}` are now
  explicit dependencies in both apps. They were only present by hoisting from
  `workbox-build`.
- **The byte-identity of the update path is now enforced**, not just documented:
  `design-tokens-ci.yml` became `cross-app-guards-ci.yml` and gained a job that
  diffs `lib/pwa.ts`, `lib/pwa.test.ts` and `sw.ts`. `admin/` running a stale
  fork of `pwa.ts` is exactly what that guard exists to prevent.
- `npm run check:csp` passes in both apps after a build; nothing about the boot
  script or `worker-src 'self' blob:` changed.

**Verified on the real device (2026-08-16)**, since jsdom proves nothing here.
Each app's `dist/` served over `adb reverse` to Chrome on the phone (localhost is
a secure context, so the worker is real), driven through
`adb forward tcp:9222 localabstract:chrome_devtools_remote` + `connectOverCDP`.
Sequence per app: load, reload to get a controlled page, rebuild with a different
`VERCEL_GIT_COMMIT_SHA`, `registration.update()`, wait for the *Nova versão
disponível* toast, then **stop the waiting worker outright** with CDP
`ServiceWorker.stopWorker` — the exact condition that used to be fatal — and tap
*Atualizar*. Both apps: `waiting` cleared, the document came back on a new entry
chunk, and **no `Service worker ignored SKIP_WAITING` line**, so the fallback
never fired. `admin/`'s run logged nothing at all after the tap.

Two things found in passing:

- **`__BUILD_ID__` barely changed locally — fixed.** It was
  `(VERCEL_GIT_COMMIT_SHA ?? String(Date.now())).slice(0, 7)`, and the first
  seven digits of a 13-digit millisecond timestamp only move every ~2.8 hours, so
  two local builds inside that window were byte-identical and there was no update
  to offer. It silently wasted the first device run. Now
  `VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? Date.now().toString(36)`, verified by two
  consecutive builds emitting different entry hashes. Vercel behaviour is
  unchanged.
- Under `vite preview`, `/_vercel/insights/script.js` falls through to
  `index.html` and throws `Unexpected token '<'`. Not fixed: a preview-only
  artifact of the SPA fallback, and those files exist on Vercel.

**Still not verified:** no real Vercel deploy of any of this. The device runs
above went against a local `dist/` over `adb reverse`, which exercises the worker
but not Vercel's headers. `npm run check:csp` covers the part that could
plausibly differ.

## Before handoff: document the whole system

Samuel intends to **sell the system and hand it off** once the program is
finished. The last step of all, after the phases above, is documentation of the
whole thing end to end — `api/`, `app/` and `admin/` — written for someone with
no access to this branch's history and no conversation context: domain rules
(SPV, BRS restrictions, brand standards, species), the two auth systems, the
event/SSE model, deployment and environment, and the operational runbook.

**The test is a new developer, or a team of them, reading it and then being able
to maintain and change the system on their own.** That fixes both dimensions:
coverage spans the whole codebase, no corner left as folklore, but depth is only
what someone has to know to work on a part safely — orientation and reasoning,
not a line-by-line transcription of code they can read themselves. Prose that
restates a function is padding; the rule it enforces and the trap it avoids are
the deliverable.

## Landed: documentation and the comment sweep, 2026-08-16

Both halves of the pre-handoff documentation step are done.

**`docs/HANDOFF.md`** is the whole-system document: what the product is, the
domain rules (SPV arithmetic, PMS and shared/copied standards, BRS watermark
licensing, species trade names, per-locale detail text), the backend shape, the
two auth systems, the event model, images, `app/`'s offline constraints,
`admin/`'s header structure, how to run and verify, deployment, an operational
runbook, and the three habits that matter most. It assumes no branch history and
no conversation context. Each component now has a README carrying its own
commands, behaviour-changing environment variables and traps — `api/README.md`
is new, `app/` and `admin/`'s gained a "Notes a maintainer needs" section.

**The comment sweep ran across all three components**, one commit each, to the
standard below plus a hard limit Samuel set during the pass: **one line, two at
most**, with anything longer moved into the component's README. Roughly 880
comment lines came out of `api/` alone. Block and JSDoc comments of two lines or
fewer became line comments so the physical shape matches the rule.

Each commit's diff was checked to carry no non-comment line, and each suite was
re-run against its pre-sweep count: `api/` 271, `app/` 327, `admin/` 215, all
unchanged. Three lint directives that had been embedded in the prose around them
were swept up and restored explicitly — `useSpvCalculator`'s and both admin
providers' `set-state-in-effect`, and `CultivarDialog`'s `only-export-components`.
`app/` and `admin/`'s four byte-identical theme files were re-synced after the
pass, since the CI diff guard covers them.

The standard the sweep applied, kept here because it also governs new code:


- **Short and useful.** No AI-artifact comments, no narrated walkthroughs, no
  restating the signature above the function.
- **Why and what, not how.** The how is the code; a comment earns its line by
  carrying the reason, the constraint or the trap.
- **Full explanations only where the logic is genuinely intricate** — and there,
  say what makes it intricate.
- **Delete anything that only bloats the reader.** A removed comment is a
  positive result, not a gap.

A comment that has drifted from its code is worse than none for a reader who
cannot ask why, so drift gets corrected in the same pass rather than trusted.
`plans/2026-08-01-comment-cleanup.md` encoded this standard; the sweep executed
against it on 2026-08-16 and the plan is now history rather than an instruction.

`CLAUDE.md` and this file remain working notes for agents, **not** the handoff
document — `docs/HANDOFF.md` is that, and the two must not be confused. The
surfaces are still moving, so the handoff document is written against what
`development` does today and has to be re-read whenever behaviour changes.

### `spring-api/`, decided and gone

Samuel abandoned the Go→Spring Boot move on 2026-08-16 and the scaffold from
`e2a6560` was deleted. Go stays. This was the one open decision that could have
invalidated a finished handoff document wholesale, so the documentation step is
now unblocked — it describes the Go backend, and nothing is waiting on a stack
choice.

## Landed: comparison flow, verifiability and display rounding, 2026-08-17

Four complaints from one walkthrough, plus the audit they prompted.

**The flow abandoned the user mid-comparison.** Adding the first calculation
cleared the result and said nothing about wanting a second; adding the second
left them on the calculator with the finished comparison a tab away. The first
add now returns to the top of `/`, the second navigates to `/comparison`. The
count is read *before* the add — the hook's state is stale for the rest of that
render. Refusals still only raise their toast.

**The add-to-comparison button read as disabled.** An outline control beside a
solid green one is not "secondary", it is "off". Now a filled tonal button on
`secondaryContainer` at the PDF trigger's size; label contrast 11.7:1 light,
8.3:1 dark. The tonal fill itself measures 1.23:1 against the card in light and
1.66:1 in dark — that is inherent to M3 filled-tonal, where the label carries the
contrast, and is why the fill was chosen over darkening a raw ramp step.

**"How can I trust this?" had no answer in the product.** `/comparison` now opens
a bottom sheet — same shell and `useSheetDragDismiss` as the cultivar drawer —
that re-derives every step from the entry's stored form through
`computeRawResults`, states the two invisible rules (percentage over the lower
value; a two-of-three majority picks the winner), and is written for a farmer:
the step is named, one plain sentence says what it means in the field, and the
formula follows as proof rather than as the explanation. The builder is pure, so
the PDF appendix that should follow will not create a second source of truth.

**Counts round for display only.** `formatCount` — whole from 10 up, one decimal
below, where rounding 0.4 plants/m² to "0" would read as none. Applied to the two
headline results, the comparison cards, the count indicators and the PDF table;
`efficiencyIndex` keeps its tenth because it is a ratio, not a count. This does
*not* undo "rounding left the calculation" under P6 above: every percentage,
verdict and projection still runs on the unrounded value. The visible
consequence, which is correct and looks wrong: two entries can both display
"127" while carrying a sub-1% delta computed on 127.4 against 126.4.

**Silent-failure audit of `app/`.** Every user-facing flow was checked for a path
that fails without telling the user. Already covered: PDF generate/share/
download, feedback send and offline queue, clipboard copy, sign-out reason,
cultivar load failure, PDF preview failure, native-share fallback to download.
Fixed here: `sessionStorage` write failures across the calculator form, result
and comparisons only reached `console.warn`, so a user could lose their work on
reload with no warning — `src/lib/sessionStore.ts` reports the failure and
`warnPersistenceFailed` raises one toast per session, since the form persists per
keystroke and would otherwise raise one per character. Corrupt stored comparison
entries were dropped silently on load; the count is now returned and reported
once per mount. Left alone deliberately: `usePartners` never surfaces its error,
but it feeds decorative footer logos only.

## Landed: one sheet shell, sheet actions, and the scroll that never happened, 2026-08-17

**`window.scrollTo` does nothing in this app.** The boot stylesheet in
`index.html` gives `html, body` `height: 100%; overflow: auto`, which makes the
body the scrolling box; `window.scrollTo` addresses a viewport that has no
overflow of its own. Both add-to-comparison scrolls were silently no-ops from the
day they were written, and jsdom cannot catch it — there is no layout. What hid
it for so long is that `scrollIntoView`, used everywhere else on the same
screens, does not care which box scrolls. `scrollPageToTop` in `utils/dom.ts`
scrolls whichever box holds the offset. The post-navigation scroll also moved
into a `requestAnimationFrame`: scrolling the outgoing page to the top leaves the
incoming one wherever the browser put it.

**The comparison's actions moved to the end of the comparison.** Export, explain
and clear sat split — two in the page header, one at the bottom — so the page
opened with two controls for something the user had not read yet. They are now
one row after the detail cards, ordered export, explain, clear: leading solid
primary, outline, ghost.

**One shell for every bottom sheet**, `components/common/BottomSheet.tsx`, with
`useSheetDragDismiss` moved beside it. There were two sheets and they had already
drifted: the cultivar sheet dismissed through a full-width footer button, the
trace sheet through a header X.

The resolution follows M3 and Google's own sheets (Maps place card, Photos info):
**drag handle plus a close button in the header, no footer close.** A footer is
for the sheet's primary action; one spent entirely on "Close" burns a persistent
band on the least valuable control while duplicating three dismiss routes that
already exist. And a gesture must never be the only way out — drag is the fast
path for whoever knows it, the button is what makes the sheet usable for whoever
does not, backdrop tap and Escape cover the rest. The header's trailing cluster
reads "what this sheet does, then how to leave it", so the cultivar sheet's
export-image icon sits left of the close.

The known tradeoff: a top-right close is a thumb stretch on a tall phone. The
drag handle and the backdrop are both reachable, which is why the footer button
was not kept as a second bottom-of-screen affordance.

## Parked, do not execute without asking

Nothing is parked. (`plans/2026-08-01-login-analytics.md` and
`plans/2026-08-01-cultivar-details-i18n.md` were both parked here and have since
been executed — see the landed sections above.)

## Open debt

From the 2026-08-16 security review (`docs/SECURITY-REVIEW.md`), all findings are
now closed — the JSON body cap and the frontend headers were fixed in that pass,
the three below afterwards. Two leave standing constraints:

- ~~**Image presign has no ownership check** (F-3)~~ — fixed. Presign takes an
  `image.Viewer`; staff stay unscoped for `admin/`'s grids, a brand session is
  scoped to its own brand logo, its partner's logo and the BRS brand's pair
  (`IsImageVisibleToBrand`). Denials are 404, not 403. Unit tests in
  `internal/image/authz_test.go`, integration tests
  `TestSecurity_BrandPresignIsScopedToWhatItMaySee` /
  `TestSecurity_StaffPresignIsNotScoped` run against real Postgres.
- ~~**Brand-login global backstop is also a global lockout** (F-4)~~ — fixed. The
  global bucket is charged by every wrong code, 100 per 15 minutes; honest
  mistyping stays far below it. Until 2026-10-17 it was charged once per
  *exhausted* IP, which an attacker rotating addresses never triggers. The
  trade-off stands: about 20 addresses can close brand sign-in for a window, and
  four-digit codes stay enumerable at that rate. Codes stay four digits by the
  owner's decision (2026-10-17): a discovered code does not matter. **The limiters are still in-memory per process, which is now a
  documented single-replica assumption**: scaling `dev-sator-api` or the
  production API past one replica multiplies both budgets and must be preceded by
  moving `internal/auth/ratelimit.go` onto shared state.
- ~~**No full CSP** (F-5)~~ — shipped 2026-08-16. Both `vercel.json` files carry
  the full policy, verified against a real build of each app driven in Chromium
  against the local full stack, zero violations; the policy and the procedure to
  re-verify are in `docs/SECURITY-REVIEW.md`. **The standing constraint is the
  hash:** `script-src` pins the inline boot script in each `index.html` by
  `sha256-`, taken from the *built* file, so editing that script and not
  recomputing ships a blank page. `npm run check:csp`
  (`scripts/check-csp-hashes.mjs`, in CI after the build in both apps) fails with
  the replacement hash when they drift. Three things only the browser found: the
  PDF preview fetches its own `blob:` URL and needs it in `connect-src`;
  presigned images come from the *bucket* subdomain, not the account host, so the
  draft's account-level entry would have blocked every logo; and html2canvas
  resolves stylesheet URLs through a `<base>`, so `base-uri` is `'self'`, not
  `'none'`.

From P4's final review, deferred to P5. `ColorModeButton`, the `admin/` circular
import and the clipboard toast were all closed by P5a; what is left:

- A toast-fires-unconditionally guard, unreachable today but not co-located with
  its precondition.
- ~~`GeneratePDFDialog` → `PdfPreviewDialog`~~ — the one other place in either
  app where a dismissable layer opens in the same tick another closes, the same
  shape as the Suporte bug. Confirmed working in Chromium on 2026-08-16 at 1440
  against the full stack.

From the partner-status/species batch, all owed a real browser or a real
Postgres before this branch is trusted:

- `api/`'s `TestCultivarSpecies` is build-tagged `integration` and has never run
  against a live database, so the DB round-trip coverage the plan asked for is
  in practice zero.
- Whether `clearSession`'s imperative `navigate` beats `ProtectedRoute`'s
  reactive redirect when deactivation lands while the user is on a protected
  route. (Its `/sign-in` banner's rendered contrast is confirmed fine, 390/1440
  × light/dark, via P5b Task 5's GATE.)
- `app/`'s footer `calc()`/`env(safe-area-inset-bottom)` on a real 390px phone,
  and whether the collapsed padding still reads right at rail/drawer widths.
- The AccountPanel logo plate's contrast under real uploaded brand art.
- ~~`admin/`'s new header overlay~~ — driven in Chromium at 390 during P5c's
  Task 13 gate: opened, photographed, dismissed with Escape, header restored.
- The desktop/popover Suporte click, never re-confirmed in isolation (batch
  Task 1).
- ~~`app/`'s `CultivarList.test.tsx` "renders cultivar cards and opens details"
  fails intermittently under full-suite load~~ — fixed in passing by `109b9db`.
  The cause was a real missing wait, not load: the drawer's subtitle is static
  chrome and renders immediately, but the spec rows under it wait on the
  per-cultivar details fetch, and the assertions on those rows sat outside any
  `waitFor`. They are wrapped now. Three consecutive full-suite runs on
  2026-08-15 were green, which is consistent with the fix but not proof on its
  own for a 1-in-3 flake — the argument is the missing wait, not the runs.
  **Not an isolated case.** Three more of the same family surfaced by 2026-08-28
  — `admin/`'s `CultivarsTable`, and `app/`'s `SPVCalculator` and `SignIn`. See
  the 2026-08-28 entry. Treat this as a standing pattern in this suite, not a
  one-off: a synchronous query against anything a portal, fetch or effect writes
  will pass locally and lose the race on CI.
- **`admin/` never got the update fix `app/` got.** Its `src/lib/pwa.ts` was a
  stale copy whose activate handler only posted `SKIP_WAITING` and relied on
  `controllerchange` to reload — but `clientsClaim` is `false`, so a worker that
  skips waiting never claims the open page, `controllerchange` never fires and
  **nothing reloads**. Tapping "update" in `admin/` did nothing at all, on any
  device. Found by reading the two files side by side on 2026-08-16 while
  chasing the report below; `app/`'s implementation and its nine tests are now
  copied across verbatim, and seven of those nine fail against the old file.
- **Verified on the device, 2026-08-16.** With the phone on the fix build and
  its page uncontrolled (`controller: false`, the state that used to be
  hopeless), an update check produced `updatefound`, `waiting: "installed"` and
  **`promptOnScreen: true`** — the prompt now reaches a page no worker controls.
  The recovery path was then run by hand on the device: `unregister() -> true`,
  reload, and the document came up on the newest bundle. The automatic sequence
  was then watched end to end on the device against a real deploy: `app/` on an
  uncontrolled page showed the prompt, the tap left the worker ignoring the
  message for the full 15 seconds, the console reported *Service worker ignored
  SKIP_WAITING; dropping it and reloading*, and at t+18s the document was
  running the new bundle. `admin/` — whose button previously did nothing at all
  — prompted and landed the new build in under two seconds, its worker still
  running. **The cost is real:** every time the fallback fires the device
  re-precaches ~5MB, which is why `injectManifest` was worth doing rather than
  leaving this as the permanent answer — it landed later the same day.
- **A stopped waiting worker never receives `SKIP_WAITING`.** Second defect,
  measured on the same device: posting the message straight to
  `registration.waiting` (state `installed`) produced no state change in 30
  seconds. The generated `sw.js` registers its `message` listener inside the
  async `define(["./workbox-…"], …)` callback, so a worker Android has already
  stopped misses the wake-up — locally it always worked because the waiting
  worker was still running. The user was left on the old build with the prompt
  already dismissed, recoverable only by clearing site data. `activateWaitingWorker`
  now falls back to `registration.unregister()` + reload when the worker ignores
  the message: the next load fetches from the network and precaches again, so it
  costs one download rather than offline support. **The proper fix,
  `injectManifest`, landed later the same day** — see the section below. The
  fallback is kept and still tested; it is now the last resort it was meant to
  be, not the normal path.
- **The update prompt was gated on `navigator.serviceWorker.controller`, and
  that is why nothing ever updated.** Caught on Samuel's own phone on
  2026-08-16 over adb + CDP (`adb forward tcp:9222 localabstract:chrome_devtools_remote`,
  then Playwright's `connectOverCDP`), which is the technique to reach for the
  next time only one device shows a defect. The device reported `updatefound`,
  `waiting: "installed"`, the precache already holding the **new**
  `index.html`, the document still running the **old** bundle — and
  `controller: false`, so the toast never fired. **A page loaded while the very
  first worker is still installing is uncontrolled for its whole life**, which
  is the state right after clearing site data, and a standalone PWA can keep
  that document alive for days. So the app could never be offered an update,
  clearing storage produced another uncontrolled document, and the trap
  re-armed itself. The gate is gone: a waiting worker is offered on its own,
  since with `skipWaiting: false` a first install never produces one. A worker
  that *took over* without waiting (no controlled client to wait for) is also
  offered, because nothing else would report it.
- **Superseded — kept for the method.** The PWA update did not land on Samuel's
  installed Android app
  (reported 2026-08-16, after the CSP shipped): the prompt appears, tapping it
  leaves him on the old build, and only clearing site data fixes it. Not
  reproduced anywhere else. What *was* measured against the live Vercel
  deployment: the worker installs, activates, precaches all 63 entries,
  controls later navigations (`workerStart` > 0) and serves the app offline —
  so registration, control and offline are fine in production, and the CSP is
  not implicated. Locally, against two builds on one origin behind the shipped
  CSP header, the whole flow works in Chromium: same-tab poll, throttled
  (400kbps/400ms) and cold start all end on the new build. **Do not trust a
  measurement taken before precaching finishes** — a page loaded while the
  worker is still installing is legitimately uncontrolled, which reads as "the
  worker never controls anything" and sent this investigation down a false
  trail. Diagnosis shipped rather than a guessed fix: `pwa.ts` now reports
  `install-timeout` / `activate-timeout` / `error` to a callback and the app
  raises a visible toast, so a button that changes nothing says why; and every
  build carries a `__BUILD_ID__` (Vercel's commit sha, else a timestamp) shown
  next to the version in the account panel, so "still the old build" is a fact
  to read rather than an impression. Next step is one real deploy with those
  two in place.
- **The sheet drag has not been retested on a real phone since the callback-ref
  fix.** Neither DevTools emulation nor CDP-synthesized touch contends for a
  gesture, so nothing local can stand in for that check.
- **Geolocation resolves on `dev-sator-api`** as of 2026-08-16 (reported by
  Samuel), with `TRUST_PROXY_HEADERS=true` and the MaxMind credentials set. The
  quota shape is unchanged and still worth watching: the GeoIP database lives in
  the container filesystem, so every deploy re-downloads ~60MB against MaxMind's
  30/day free tier. A Railway volume would fix it; a crash-looping service would
  burn the quota first.
- A brand whose code changed keeps its already-issued access token until it
  expires, so the sign-out lands at the next refresh, not instantly.
- P4.5's browser pass covered `admin/` fully in both Firefox and Chromium
  (1440x900 light and dark, 390x800, fill axis confirmed on both nav
  variants, no empty or oversized `svg`) but
  `app/` only as far as the brand-code screen — signing in needs a brand code
  that is not in `api/.env`. `app/`'s authenticated icon surfaces are unchecked
  in a browser.
- The mobile cultivar card's species line is covered by a test but was never
  seen rendered: the local database has no cultivar with a species set.

Found while refreshing these docs on 2026-08-15, not fixed:

- ~~**Nine `admin/` dialogs render a bare `<Dialog.CloseTrigger />`**~~ — swept
  2026-08-15. It was **ten**, not nine: `users/UserDialog.tsx` was missed when
  this item was written. Each now wraps a real `CloseButton` with `asChild`,
  carrying `aria-label={t('common.close')}` and the same `disabled` flag the
  dialog's own cancel button already used, so the X can't be clicked mid-save
  while cancel is disabled. `PmsGrid`'s footer button has no such flag, so its
  X has none either. Verified in Chromium at 1440 and 390 on
  `RemoveAvatarDialog` and `UserDialog` through a temporary entry-point
  harness: one 36×36 `<button>` containing an `svg`, no page errors, and the
  dialog actually closes on click (`dialogAfterClick: 0`) — the markup is
  identical across all ten, so the other eight ride on that.

From the cultivar-detail i18n work, all moot since 5.30.0 removed DeepL:

- ~~**Nothing has run against the real DeepL API.**~~ — done 2026-08-16. A real
  key and a real save went through, and `backfill-translations` ran against the
  database. Every automated test still fakes the `Translator`, so CI does not
  cover the live request path; that one run is the evidence.
- **Deployment order still applies to the next environment.** Migration `00021`
  applies on push, and `DEEPL_API_KEY` / `DEEPL_BASE_URL` must be set on the
  target service *before* the push or every cultivar-details save fails 502 the
  moment the new code is live. Run `backfill-translations` (`--dry-run` first)
  after, or existing rows keep empty EN/ES.
- Still owed: `app/` rendering the localized fields **seen in a browser** in EN
  or ES. The code path is exercised by tests, the rendering is not.

Found during P5a, deliberately not fixed there:

- `admin/` has many pre-existing intra-feature barrel cycles — a feature's files
  importing their own `index.ts` — in cultivars, partners, standards, legal and
  `utils`. Unrelated to P5, untouched, and none of them is the layout cycle
  Task 4 broke.
- `app/src/test/utils.tsx`'s `render` never wraps in `LanguageProvider`. It works
  only because `LanguageContext`'s default `t` is bound to the pt dictionary, so
  every test asserts Portuguese copy by accident rather than by choice. Same in
  `admin/`. Worth knowing before P5b writes an i18n-sensitive assertion.
- The P5a plan's own `git add` lines used directory pathspecs, contradicting the
  shared-tree rule stated in the same document. Implementers committed by exact
  path instead. Fix the template, not the history.

### History note

Commit `8d52769` ("`admin/` MotionConfig") also carries the
`ScrollToTopButton.tsx` deletion hunk, which belongs to `adcfaa8`: a sibling
agent's staged `git rm` was swept in by an otherwise correctly-scoped `git add`.
Tree state on `development` is correct; only the attribution is wrong. Nothing
is pushed and no rebase was attempted — same disposition as the `351e6ac` note
above, worth one squash pass at branch finish if clean history is wanted.

Browser verification is Chromium now, not Firefox — most users are on Blink.
The skill moved to `~/.claude/skills/playwright-chromium`; install browser
builds through the driver's own CLI, never `npx playwright install`, which
deletes other versions' builds.


## Comparison labels, image loading, and brand session revocation

Three problems found while using the app, and what each turned into.

**Two comparison entries could be indistinguishable.** `entryLabel` named an
entry by cultivar plus standard, so two quotes for the same cultivar under the
same custom standard rendered as one string twice — the verdict, the indicator
columns and the PDF all attributed numbers to a name that named both.

The rule now is *the shortest unambiguous form*, in `comparisonLabels`: a bare
cultivar name when it is unique, name plus standard when the name collides, and
an `A`/`B` chip when the full label collides. Only the last case switches the
chips on, so the common case still reads as prose. The subjects list is the
legend — chip, name, standard, and the first input that differs between the pair
(price, then seed rate, then PMS, purity, viability, germination, method,
spacing). Because the chips are the only identity below the fold, a compact
fixed bar fades in once the legend scrolls out; it is `position: fixed`, not
sticky, because an in-flow bar reserved a blank strip under the legend it
duplicates. Verified in Chromium at 412px. The PDF never shows a bare letter —
it is read with no legend to scroll back to, so the letter always travels with
what it stands for. Adding a calculation identical to one already held is now
refused rather than rendering a 0% verdict between two identical rows.

**Partner logos flickered while loading.** `PartnersGrid` pointed `<img src>` at
`ui-avatars.com` with `background=random` whenever the real URL had not resolved
yet, so every card painted a third-party avatar in a random colour and then
swapped. `useImageURLs` returned a plain map, which cannot distinguish "still in
flight" from "there is no image", so it now returns `{ urls, isResolving }`
backed by an `attempted` set and the logo has three states.

**Images arrived late everywhere**, which was two separate faults. The
service worker's `CacheFirst` image route keyed on the full presigned URL, whose
`X-Amz-Signature` changes on every presign — the cache never hit once, it only
accumulated duplicates. It now keys on `origin + pathname`. Separately the
presign cache was a module-level `Map` that died on every reload, so a page load
always paid a round trip per image before the browser could even start fetching
the bytes; it is now persisted in `localStorage`. Both caches outlive the session
that was allowed to read them, so sign-out clears the stored URLs, the in-memory
map, and tells the worker to delete its image cache — through `lib/imageCache.ts`,
which is standalone because importing the images feature into `AuthProvider`
would close an `auth → images → auth` cycle through `fetchWithRefresh`.

**Changing a brand code did not visibly sign anyone out.** It did revoke the
brand's refresh tokens, but nothing checks an issued access token against that,
and `app/` renders from IndexedDB regardless — so the user worked on for up to
the full `JWT_EXPIRATION`. The two intents are now separate. A code edit is
usually a typo fix and asks, defaulting to revoke, because the 4-digit code is
the brand's entire credential and a rotation after a leak must not leave old
sessions alive for the 7-day refresh window. (The standalone "end sessions"
action that once sat beside it is gone — see 2026-08-18, below.)

For the kick to land now rather than in fifteen minutes, the SSE registry had to
learn who each client is. It tracked only subject *type*, so a revocation would
have signed out every brand in the system; it now carries the subject id and
delivers an unnumbered, unpersisted `session_revoked` frame to matching clients
only, which keeps it out of the catch-up replay. SSE is live-only, so an offline
client hears nothing and is stopped instead by its next failed refresh — the
confirm text says so rather than promising everyone is out immediately.


## What was verified outside jsdom, and how

**The image cache key, on a real Android device** (Chrome 151, served over
`adb reverse` so localhost is a secure context and the worker is real). The
worker has no `clientsClaim` by design, so the first load is never controlled —
register, then reload into it, or `navigator.serviceWorker.controller` stays
null and the test looks broken.

An `<img>`, never `fetch()`: only a real element carries
`request.destination === 'image'`, which is what the route matches on. After
loading `presigned-object.png?X-Amz-Signature=AAAA`, `images-v2` held exactly one
entry, keyed `.../presigned-object.png` with the query gone. The object was then
**deleted from the server** and loaded again under a *different* signature: it
still painted, and the cache still held one entry. On the old full-URL key that
was a miss and would have 404'd. `CLEAR_IMAGE_CACHE` dropped the cache entirely.

Two controls, because the first attempt's control was wrong — a `?cache-buster=`
URL also loaded, which proves the stripping rather than proving the server was
empty. A never-cached, absent object fails to load (the worker is not inventing
responses) and a never-cached, present one loads from the network and is then
cached under its own stripped key.

**Brand session revocation, end to end against `./run up`.** Run against the
since-deleted `POST /partnerbrands/{id}/revoke-sessions`; the SSE half of what it
proves still holds for a code rotation. A brand signs in, a second bystander
brand signs in, both open `/events`, and staff revoke: 204, the target's stream
receives
`event: session_revoked`, the bystander's receives nothing, and the refresh-token
count goes to 0 for the target while the bystander keeps its 1. That control is
the point — before the registry carried the subject id, this would have signed
out every brand on the server.

**The `admin/` update hang, reproduced and then disproved on the same device.**
Clicking "Atualizar" left the app on its boot screen forever. Root cause:
`admin/`'s `injectManifest` precached only six entries — the shell and its icons,
no JS. A precached `index.html` therefore outlives the assets it names, and
`vercel.json` rewrites a missing asset to `index.html` with a `200 text/html`
(checked live against a fabricated `/assets/index-DOESNOTEXIST.js`). The module
script then fails strict MIME checking and React never mounts. The trigger is a
*second* deploy landing between the prompt appearing and the click; `app/` was
never affected because it precaches all of its JS.

Reproduced with three successive builds served through a script that mimics
Vercel's rewrite: `Failed to load module script: Expected a
JavaScript-or-Wasm module script but the server responded with a MIME type of
"text/html"`, `rootChildren: 1`. With `globPatterns` widened to match `app/`
(42 entries, 2.3 MiB, largest chunk 607 KB — under Workbox's 2 MiB per-file
limit), the identical sequence mounts. Reset the device between runs: the first
re-run inherited the broken worker and looked like a failure that was really
leftover state.

Two things cost time and are worth knowing: the API prefix is `/api/v4` (root
`VERSION` is truth, so it moves with a major), and every unsafe method needs an
`Origin` header from `ALLOWED_ORIGINS` or `csrfProtect` answers 403. `./run up`
also refuses to start with pending migrations, and `./run migrate` needs postgres
already up — start the compose `postgres` service alone first.
