# Sator — system handoff

For a developer who has never seen this repository and has to change it safely.
It does not transcribe code: where a file is the authority, this names it.

Per-component detail: `api/README.md`, `app/README.md`, `admin/README.md`.
Standing rules: `CLAUDE.md`. Branch state and open debt: `docs/STATUS.md`.

---

## 1. What the product is

Sator calculates **SPV — Sementes Puras Viáveis** (pure viable seeds) for forage
seed buyers. From a lot's label — purity, viability, germination, thousand-seed
weight — plus a sowing rate, it answers what decides a purchase: viable seeds and
established plants per square metre and per linear metre, and cost per hectare.

- **`app/`** — customer application. Calculator, cultivar catalogue, comparison
  of two calculations, PDF reports. Installable, offline-capable, phone-first.
- **`admin/`** — staff application. Cultivars and agronomic details, partners and
  brands, per-brand standards and PMS tables, users and roles, login analytics.
- **`api/`** — Go. Source of truth for every rule below; the frontends mirror
  rules for the interface's sake, they never own one.

Customers have no accounts in the usual sense: a **code** — a partner selling a
brand — signs in with four digits, and that session is the identity behind
everything the customer application does. A code belongs to a seller partner and
points at a brand; several partners can sell one brand, each with its own code,
and they all see the brand's standards. No public self-registration, no payments, no
multi-tenancy beyond partner/brand, no native app — treat all four as out of
scope unless someone puts them back in.

Product text is Portuguese; code and engineering docs are English. The interface
ships in Portuguese, English and Spanish, Portuguese being the source language.
`<html lang>` follows the chosen language, not the source one: `index.html`'s
boot script resolves it for the first paint, `LanguageProvider` keeps it current
after a switch.

---

## 2. The domain rules

Each is enforced in `api/`. Some are reproduced in the frontends for immediacy;
that duplication is deliberate.

### 2.1 The SPV calculation

`app/src/features/calculator/utils/spvCalculations.ts` is the authority and is
short enough to read in full.

```
pure seeds per gram          = (1000 / PMS) × purity
pure viable seeds per gram   = pure seeds per gram × viability
pure viable seeds per m²     = pure viable seeds per gram × kg/ha × 0.1
established plants per m²    = pure viable seeds per m² × germination
investment per hectare       = price per kg × kg/ha
```

The seller can also ask for the kg/ha that reaches a plant target. Every result is
linear in kg/ha, so the formula is solved for it (`requiredWeightPerHectare` in
`utils/formState.ts`; spacing is centimetres in the form, metres here):

```
kg/ha (broadcast) = target × 10 ÷ (pure viable seeds per gram × germination)
kg/ha (inline)    = target × 10 ÷ (pure viable seeds per gram × spacing m × germination)
```

The target is established plants per m² (per linear metre inline). The result is
rounded **up** to 0.1 so the target is met, with an epsilon so float noise such as
30.000000000000004 does not add a whole step. The figure is written into the form and
the forward calculation runs on it unchanged.

Two properties matter more than the arithmetic. **Nothing rounds before a view
formats it** — `computeRawResults` returns raw numbers and the comparison feature
derives from the same function, so the table and the report cannot disagree.
Money is the exception, fixed to two decimals, because a floating-point artefact
in a currency string reads as a bug. Views round counts on the way to the screen
(§2.6), which is not the same thing and must not migrate upstream. And
**per-linear-metre figures depend on row
spacing**, so they are comparable only between two inline sowings; the comparison
drops them when the two sides used different methods.

### 2.2 PMS, standards and where a number comes from

PMS belongs to a seed lot, not a cultivar, so a brand records the values it works
with. A **standard** is a named table of PMS values owned by a brand,
holding one value per cultivar; picking one fills the calculator's PMS in.

Three cases, and the third causes the bugs:

1. The standard has a value for this cultivar — use it, read-only.
2. The user picks the explicit "Other" option — editable.
3. **The standard exists but has no value for this cultivar** — also editable,
   and a normal state, not an error.

Case 3 has broken twice. Editability must be derived fresh from the form, the
cultivar and the standards list on every render — never from whether a typed
value happens to be null, which only resynchronises when the *standard* changes
and goes stale the moment the *cultivar* does.

Standards can be **shared** or **copied**, and the difference is the feature:
share points two standards at one `pms_set` so edits on either side change both;
copy forks the values at creation and later edits never reach the copy.
Detaching forks onto a new set and clears sharing on both sides. Deleting one
side of a shared pair must not take the set — the set dies with the last standard
pointing at it. Deleting a *brand* cascades in the database and bypasses the
service's orphan cleanup, so another brand on that shared set must keep working.
`api/internal/server/integration_test.go` enumerates these as numbered scenarios;
read them before changing the feature.

### 2.3 BRS cultivars and watermark licensing

BRS cultivars are EMBRAPA-restricted. Not every brand may sell them, and a report
for one must carry the logos of a brand that may.

Resolution (`api/internal/partner_brands`): the brand the session's code sells
when it is licensed (`can_sell_brs`), otherwise the single brand designated
default BRS brand. The licence lives on the brand, so every code selling Ponto
Alto or Nova Safra inherits it; a store's own brand stays unlicensed and falls
back to the default. If neither exists resolution **fails** and PDF generation aborts — an
unlicensed watermark is exactly what this feature exists to prevent. The same
resolution picks the standards, so standards and logo cannot disagree.

- At most one brand holds the default (partial unique index), so granting it
  strips the current holder in the same transaction.
- A check constraint forbids default-without-licence; `admin/`'s form mirrors it
  so unchecking the licence cannot produce a state the backend rejects.
- The licence rides the brand auth response as `can_sell_brs`, so `app/` decides
  locally: a licensed brand never calls `GET /standards/brs` or `GET /brs-brand`
  at all, because both resolve to the session brand it already holds. Only an
  unlicensed brand fetches, and `StandardsProvider` prefetches that at boot and
  caches it.
- Licence changes cannot ride an SSE *entity*: neither `brands` nor
  `partner_brands` is in `brandVisibleEntities`, so a brand session never receives it. They ride the
  `session_refresh` control frame instead — targeted at the edited brand, or
  fanned out to every brand session when the default holder moves.

### 2.4 Species

`api/internal/cultivar/species.go` holds the nineteen accepted binomials. **The
displayed genus is a trade name, not the binomial's first word**: the trade still
says *Brachiaria* and *Panicum* where taxonomy says *Urochloa* and
*Megathyrsus*. Never split the binomial — read the field or call
`GET /cultivars/species`. Genus and label resolve at map time and are never
stored; an empty species normalises to `NULL`.

### 2.5 Cultivar details and Pasto Certo

Details carry **published values only**, each traceable to a source: uses, growth
cycle, propagation, nine O5 levels (1 = baixa … 5 = alta), seven ranges stored as
`numrange`, and `sources`: an ordered jsonb list of `{type, title, url,
checked_on}`, at most 10, `type` one of `embrapa`/`unipasto`/`other`. The first
entry is the primary source ("Embrapa recomenda …"); the owner's order is Embrapa,
then Unipasto, then the rest. There is no free text, so nothing is translated;
DeepL is gone. Migration `00039` archived every old row whole in
`cultivar_details_archive` rather than converting values nobody could trace, and
kept the old columns so a rollback image still starts. `00040` turned the single
`source*` columns into a list of one and keeps them for the same reason; a later
migration drops both sets. `PATCH` replaces the details as sent.

Staff fill the form from Embrapa's Pasto Certo. Its pages are an empty shell that
a browser fills from a signed API, so the API cannot fetch them itself: the
separate `reader/` service opens the page in headless Chromium and returns its
label/value pairs (`reader/README.md`). `POST /pasto-certo/read` (staff only)
checks the link, calls the reader, and maps labels to fields in
`internal/pastocerto`. Nothing is saved; staff review and press Salvar.

- Only a missing **required** label (Cultivar, fertility) fails a read, as
  `pasto_certo_page_unrecognised` 502: the page changed shape. Most labels are
  legitimately absent for many cultivars, so any other gap lands in `missing`,
  and a value no parser reads lands in `unrecognised` with its raw text.
- Scale words map to the ends and middle: baixa/desfavorável 1, média/
  intermediária 3, alta/favorável 5, "muito" clamps. A two-word value takes the
  step between neighbours ("Média a Alta" 4). Seasonal pairs (dry, wet) join into
  one range.
- Pasto Certo shows no growth cycle; staff enter it.
- Errors: `pasto_certo_url_invalid` 400, `reader_unavailable` 503 (also when
  `READER_URL`/`READER_TOKEN` are unset), `pasto_certo_unreachable` 502 (the site
  refused the navigation), `pasto_certo_not_loaded` 504. A 5xx keeps
  its `code` and masks only its message.

### 2.6 The comparison and its verdict

Two calculations, never three: a third card has no place in a verdict, so a
further add is refused rather than silently dropping the oldest, and an identical
pair is refused too — it would render a 0% verdict and two rows nothing can tell
apart. Both refusals raise their own toast; the user never loses the calculation
they just ran. Entries live in `sessionStorage` only, never on the server.

Two rules decide what the client is being shown, and both are stated in the app
because a client who cannot check them has to take the number on faith:

- **The percentage is taken over the lower value** — `(high − low) / low × 100`.
  "A is 50% better than B" means A is 1.5 × B.
- **The winner is a two-of-three majority** across established plants per
  hectare, cost per 1,000 established plants and the efficiency index. The
  advantage rows restate figures that already voted, so they are excluded from
  the tally.

`utils/calculationTrace.ts` re-derives every step from the entry's stored form
through `computeRawResults`, so the sheet that explains the verdict cannot drift
from the arithmetic that produced it. It is pure and locale-aware: a PDF appendix
can consume it without creating a second source of truth.

**Counts round for display only.** `formatCount` prints seeds and plants whole
from 10 up and keeps one decimal below that, where rounding 0.4 plants/m² to "0"
would read as none at all. Nothing upstream rounds — see §2.1 — so two entries
can legitimately both display "127" while carrying a sub-1% delta computed on
127.4 against 126.4.

**A comparison entry is editable.** "Editar" removes the entry and loads its form
and area into the calculator through router state (`openInCalculator`), consumed
once and then replaced with `null`, since `history.state` survives a reload. Undo
puts the entry back at its old index. The cultivar catalogue's "Calcular com esta
cultivar" uses the same channel. Opening a stored comparison from the history is the
same idea in the other direction: `openInComparison` hands `/comparison` a
`comparisonLoad` (`readComparisonLoad` trusts nothing), consumed once, with an undo
toast when it replaced other entries.

---

## 3. How the pieces fit

### 3.1 Backend shape

`cmd/api/main.go` → `server.InitServer` → `MapHandlers` is the composition root.
Hand-wired, no DI container: a new dependency is added there. Each
`internal/<domain>/` is handler / service / model+mapper / dto. Database access
is `pgx` with `sqlc`-generated queries; `internal/db/sqlc/` is generated, never
hand-edited and never swept up in a rename.

Every write is: open a transaction, build a querier on it, write, record an event
in the same transaction, commit, and only then broadcast. Broadcasting first
advertises a row that may not exist. External HTTP calls happen *before* the
transaction opens; the Pasto Certo read opens none at all.

Domain errors live in `internal/my_errors` and must be added to the `HTTPStatus`
switch. Responses carry a machine-readable `code`; both frontends branch on that,
never on message text.

### 3.2 The two auth systems

Two systems, not interchangeable, sharing one JWT secret:

- **Staff** (`internal/user/auth`) — email and password, used by `admin/`.
  Superuser is a flag on the user row.
- **Code** (`internal/partner_brands/auth`) — a four-digit code, used by `app/`.
  The subject type is still `partner_brand` and the subject id a
  `partner_brands.id`, which is the code's row: it names the *seller* partner and
  the brand it sells. The session guard reads the seller's `is_active`, so
  deactivating the brand's owner leaves a store's code working; deactivating the
  store ends it.

Because both sign with the same secret, a valid signature proves nothing about
which system issued a token. The `subject_type` claim does, and
`RequireSubjectType` enforces it. Without that check a brand session — obtainable
by guessing one of ten thousand codes — reaches every admin route. **This is the
single most important invariant in the codebase.**

Cookies are scoped to the API host, not the frontend origin, and `www.` and
`admin.` are one site, so one browser sends a staff and a brand session to every
request. Hence separate cookie names per system, routes for one system reading
only its cookie, and subject-scoped session endpoints. Routes open to both pick by
audience: an access token's `aud` is the Origin that signed in, and `RequireAuth`
takes the cookie issued to the calling app. A third subject
type means extending `routes.go`, `handleSessionRefresh` and `handleSessionMe`;
there is no registry.

A code is its only credential, so rotating it revokes that code's
refresh tokens *and* stamps `partner_brands.sessions_revoked_at` in the same
transaction. The stamp is what ends the sessions already out there:
`RequireActivePartner` refuses any access token whose `iat` predates it, so a
device that slept through the revoke is stopped at its next request rather than
living out the token's expiry. Both sides are second-precision — the column is
written `date_trunc('second', NOW())` — so the sign-in that follows a revoke
inside the same second survives. There is no standalone revoke endpoint: ending
sessions without rotating the code only made everyone retype the same code.
Deleting a code does the same and pushes `session_revoked`. Deactivating a
partner ends its codes' access on every device — the rejection
path revokes every refresh token for the subject, not just the one presented —
and pushes `session_revoked` to each of its codes, so an open app leaves at once
instead of at its next request.

Brute force is held off by an in-memory limiter keyed per IPv4 address or IPv6
/64, plus a global counter charged by every wrong code and closing brand sign-in
for the window after 100. The global one is the backstop against an attacker
rotating addresses. The client address is `X-Real-IP` when `TRUST_PROXY_HEADERS`
is on, the header Railway's edge documents as the client's; turning it on
without such a proxy makes the per-IP limit resettable. Four digits is ten thousand codes, so the backstop
slows enumeration rather than preventing it. That is accepted: codes stay four
digits by the owner's decision, since a discovered code does not matter.

### 3.3 Events and SSE

Writes record an event row and broadcast it (`internal/sse`). A payload carries
only identifiers — id, type, entity, who, when — never data; clients use it as a
signal to refetch what they were already authorised to read. Brand sessions see a
restricted subset of entities, staff see everything.

Two things to remember. A reconnect replays only the **newest event per entity**
since the client's stored `lastEventID`: events carry no payload, so that is all a
backlog would say, and a client with no stored id gets nothing. Control frames are
never replayed, so anything that must survive a disconnect still reconciles on
mount. And the backend's broadcast string and the frontend's
check string are maintained separately and easy to typo apart — a mismatch fails
silently, nothing errors, the screen just never updates.

A stream can also die on authentication. `EventSource` sends no header and
carries no way to retry a handshake, so once the access cookie expires the
server answers `401` and the stream stays dead — in production it stayed dead
for minutes while retrying every three seconds and logging ninety consecutive
401s. Both providers now call `refreshSession()` before any reconnect and back
off from 3s to 60s, resetting on `open`. `refresh` is exported as
`refreshSession` from each app's `auth.ts` and imported **by path**, because the
auth barrel imports the provider back.

Beside the numbered stream run two unnumbered control frames, neither persisted
nor replayed: `session_revoked` ends a session and carries `{"reason": ...}`, the
same `partner_inactive`/`sessions_revoked` code the guard would answer, which
picks `app/`'s sign-in banner; `session_refresh` tells one
brand — or every brand, when the default BRS holder moves — to refetch its own
brand and the standards resolved under it. They exist so brand-management changes
can reach a brand session without putting `brands` or `partner_brands` on the
visible-entity allowlist: a code is reachable with a guessed four-digit code and must not
observe staff activity. Because they are never replayed, `AuthProvider` also
refreshes the brand with `getMe()` on boot.

Moving a code to another brand also broadcasts a `brand_standards` event, because
the app reloads standards only on that entity and the code's brand just changed
under it.

### 3.3a Footer entries

`footer_entries` holds the footer's ordered list, at most 4: a row is a partner
entry (`partner_id`, everything else read live from the partner) or an own entry
(name, logo, plate, optional site). `GET /footer-entries` is open to staff and brand
sessions; `POST`, `PATCH /footer-entries/{id}`, `DELETE` and `PUT
/footer-entries/order` are staff-only. Every write takes one advisory lock inside
its transaction and emits a `footer_entries` event (an update to a partner in the
footer emits one too), and `footer_entries` is on the brand sessions'
visible-entity allowlist. An empty table means the clients fall back to the
bundled Basso and MHM. A partner in the footer cannot be deleted
(`partner_in_footer`). Routes, bodies and codes: `api/README.md`, "Footer entries".
Staff edit the list on `admin/`'s Rodapé page (`/footer`); `app/` caches it in
IndexedDB and draws both footers from it (`app/README.md`, "Footer entries"). The
feature was called "credits" until 5.9.0, which read as money in Portuguese;
migration 00030 renamed the table.

### 3.3b Negotiations

Every PDF a seller shares or downloads, and every plain-text summary shared or
copied (`format` `pdf`/`summary`, migration `00034`; history reshares included),
becomes a *negociação* in `negotiations` plus `negotiation_items` (one item per calculation,
two per comparison), migration `00031`. It is not a sale and the console never
says so. The seller is snapshotted by name (code, partner, brand), so the FKs
(`ON DELETE SET NULL`) only keep filters working while the row exists. A trigger
deletes rows older than 5 years from receipt, the retention the privacy policy
states. The record stores the client and farm name, never an IP: city, state and
country come from the request IP at receipt.

`POST /negotiations` (`brandOnly`) is idempotent on the id the device generates:
201 for a new row, 200 for a retry, and a retry writes no second event.
`negotiation_created` is not on the brand allowlist. The staff report routes
under `/reports/negotiations` (`summary`, `breakdown`, list, `{id}`, `export`,
the two `anonymize` routes) are all `staffOrForbidBrand`. Client names, the list,
the detail, the CSV, anonymise and the `client` dimension and filter need a
superuser, which the service reads from the database on each request, so a
demotion bites at once. Days and months are Brasília's, applied to
`delivered_at`. A comparison counts by its first item only in every total; summaries count like
PDFs. Reports count *quotes*, not sends (migration `00035`): the API hashes each send's
commercial content into `quote_key` at receipt, so a summary, its PDF and history resends are
one negotiation, dated by the first send, through the `negotiation_quotes` view; the app
sends nothing extra. Anonymising one send clears the whole quote. The usage totals report
`pdfs_sent` and `summaries_sent` per send, apart. BRL
(seller language `pt`) and USD are never converted. The CSV is `;`-separated
with a BOM, has a `Formato` column and Portuguese labels for the coded values, and a cell starting with a formula character gets a leading `'`.
Routes and shapes: `api/README.md`, "Negotiations".

`app/` queues each record in its own IndexedDB, `${appName}_outbox`, and uploads
it under the session of the brand that made it, even after sign-out (30 days
at most). `admin/` reads it on Relatórios › Negociações.
`docs/LEGITIMATE_INTEREST_ASSESSMENT.md` is the LGPD art. 10 §3 record for this
processing.

### 3.3c Usage

Once per Brasília day per brand `app/` sends `POST /usage/ping` (`brandOnly`, 204, no
event) with a random device id that survives sign-out. The server stamps the row with
its own Brasília day and the geo of the request IP (the IP is not stored) into
`usage_days`, one row per code, device and day, migration `00032`. Raw rows are access
records and live six months (Marco Civil art. 15, LGPD necessity). A statement-level
trigger first folds each complete month into `usage_monthly_codes` and
`usage_monthly_places`, which hold no device, claiming the month in
`usage_rollup_months` so it is never counted twice, and then purges. The claim is an
`INSERT ... ON CONFLICT DO NOTHING RETURNING`: a concurrent statement blocks on it until the
first commits (then skips) or aborts (then claims). Months are claimed oldest first, so two
statements cannot deadlock, and the purge runs only after every month with rows is claimed.
A month is claimable from the 2nd of the next (`usage_claim_horizon`, `00033`), since a claim
is final and a ping stamped before midnight can commit after it. Rows snapshot the code and a
deleted code only nulls `partner_brand_id`, so its usage still folds under that code.

`/reports/usage/{summary,breakdown,inactive}` are `staffOrForbidBrand` and open to all
staff. A range that reaches past the raw window reads the rollups: devices are null,
granularity is month, the `rollup` flags are set (a range starting mid-month reads the
whole month), and the `device_type` and `os` breakdowns answer 400. Routes and shapes:
`api/README.md`, "Usage".

### 3.3d Test codes

Staff test with real codes, so `partner_brands.is_test` (migration `00037`, a switch on the
console's code form) takes a code out of both reports. The exclusion is at read time, in every
report query of `negotiations.sql` and `usage.sql`, so marking a code hides its past as well
and unmarking brings it back; the negotiation detail and anonymisation still reach its rows.
Deleting a test code, alone or with its partner, deletes its negotiations and usage rows in a
`BEFORE DELETE` trigger: the report stores keep a deleted code's rows unlinked, where the flag
can no longer find them. Pings and negotiations are still recorded for a test code.

A test code is a credential no report watches, so it signs in only once staff open it:
"Liberar um acesso" on its row (`POST /partner-brands/{id}/unlock-login`, migration `00038`)
sets `login_unlocked_until` ten minutes ahead, and the first brand login inside that window
clears it in the same `UPDATE`. Locked, the login answers exactly like a code that does not
exist and charges the global backstop. Marking a code as a test revokes its sessions, since
none came through an unlock; unmarking drops an open unlock. A test code's logins are not
recorded in `login_analytics_events`, and its breakdown reads empty, so the row opens the code
form instead. The unlock's event row names the staff member who opened it.

### 3.4 Images

A brand session may fetch the image of its seller partner, of the brand it sells,
and of the default BRS brand and that brand's owner, plus every footer entry's logo (an
own entry's, or a footer partner's). Nothing else is visible to it.

Partner logos, brand logos and user avatars go through `internal/image` to
S3-compatible storage (R2 in production, MinIO locally), deduplicated by
SHA-256 — two entities can share one object, so deleting one must not remove the
file from under the other. There is no public URL: a client resolves an id to a
short-lived presigned URL. Reading those bytes with `fetch`, which the PDF
watermark does, needs a CORS policy on the bucket, and writing that policy needs
a more privileged token than the server has. See "Operator commands" in
`api/README.md`.

That policy is the one piece of this that has already failed in production, and
it failed silently: the bucket answered `200` with no `Access-Control-Allow-Origin`
at all, so every report fell back to the bundled logos while the same object kept
rendering fine in an `<img>` — a no-CORS image load needs no header, `fetch`
does. The same symptom has a second cause: R2 sends no `Vary: Origin`, so once the
header avatar's `<img>` has loaded a presigned URL, a plain `fetch` of it reads the
header-less copy from the HTTP cache and fails CORS. `features/images/logos.ts` fetches
with `cache: "no-store"` for that reason. Two things make the policy easy to re-break. Origins match as exact strings, and
`app/` is served from **`www.calculadoraspv.com.br`**, so an allowlist holding
only the apex covers nothing. And `sync-cors` overwrites whatever is in the
dashboard with `ALLOWED_ORIGINS`, so a hand-written policy that disagrees with
that variable lasts until the next run.

Two consumers of that CORS policy exist now, not one. Besides the PDF watermark
in `app/`, `admin/`'s logo preview samples the logo's pixels through a canvas to
measure contrast, so **admin's own origin has to be in `ALLOWED_ORIGINS` too** or
the preview still shows the logo and silently shows no numbers. That is the
designed degradation, not a bug, but it means the panel is only useful where the
policy lists the console.

Whatever is uploaded comes back as a transparent PNG, because that is what the
PDF watermark and the web banners need. PNG, JPEG, GIF and WebP decode through
Go's own image packages; SVG has no magic number, so it is sniffed by its root
tag in the first kilobyte and rasterized with `oksvg` at the 1024px bounding box
instead of at its nominal `viewBox`, which for vector art is usually tiny. The
one gap worth knowing: `oksvg` renders paths, shapes and gradients but **ignores
`<text>` and drops it without an error**, so a logo with live text has to be
uploaded with its text converted to outlines, or as a raster file.

Uploaded artwork is fixed ink: it cannot be recoloured to suit a theme, and a
logo whose wordmark is white disappears on the light plate every surface used
before. So the plate is a property of the entity, not of the viewer's theme —
`partners.logo_plate` and `brands.logo_plate`, `'light'` or `'dark'`,
`NOT NULL DEFAULT 'light'` so no read site handles a null. `image.ResolveLogoPlate`
validates it ahead of the upload in both create paths, so a rejected value cannot
leave an orphan object in the bucket. Both frontends read it through their own
`logoPlateBg` helper; `admin/` is where it is chosen, in the preview dialog that
measures the contrast on each plate and names the one that clears AA.

A report's watermark carries the seller partner and the brand (Basso is the
seller when Basso's own code is in use). Both footers, the app's and the
report's, draw the footer entries staff configure in `admin/` (§3.3a), the same for
whoever is signed in — never the seller's own logo, which is in the app's account
panel instead, under the partner line. `app/` caches the list in IndexedDB and
falls back to the bundled Basso then MHM while it is empty or was never fetched;
those two links live in `app/src/constants/footer.ts`.

**`GET /partners` is staff-only, and answers a brand session 403, not 401.** The
footer used to fetch it, which cached every partner on every device and let one
store see another. A 401 would make an installed app rotate its refresh token on
every footer load, so `staffOrForbidBrand` in `routes.go` routes a brand cookie
to a 403. `GET /partners/{id}` answers a brand session only for its own seller
partner and 404s otherwise. The app clears its `partners` store and writes back
only its own partner, in one transaction.

The PDF watermark does not take a plate. It bakes the logo at 9% alpha onto white
paper, so it is a ghost by design and no plate would change that — the preview
shows that panel too, captioned, because "why is my logo so faint in the report"
is otherwise a support question.

### 3.5 Recording acceptance of the legal documents

`LEGAL_VERSION` (a date string, one per frontend) is the version of the privacy
policy and terms of use in that build. Bumping it re-prompts everyone.

Acceptance is recorded twice, on purpose. `localStorage` is the gate: it is what
`App.tsx` reads to decide whether to render `AcceptTerms` instead of the router,
and it has to work before there is any session, since the gate sits above
sign-in. Someone holding an older version gets `TermsUpdateDialog` over the
mounted app instead: one agree button, no close, hidden on `/legal/*` so its links
can be read. Until they agree nothing is recorded: the usage ping waits on it. That local record is a UX flag, not evidence. The evidence lives in
`legal_acceptances` (subject id, subject type, document version, document hash, timestamp),
written by `POST /legal/acceptance` from `useLegalAcceptanceSync`, which fires
from `App.tsx` once a session exists and the current version is accepted. The endpoint is idempotent on
`(subject, version)`, and a failed POST leaves the local `legalAcceptanceSynced`
marker unset so the next mount retries. Both subject types accept the same
documents, so the route is `protected`, not staff- or brand-specific.

The documents ship in each frontend's bundle (`features/legal/assets/*.md`), and each
`vite.config.ts` hashes them at build time into `__LEGAL_HASH__`: sha256 over the six files in
name order, each name and body followed by a NUL. The POST requires it (`document_hash`, 64
lowercase hex, migration `00036`), so a record names the exact text, even after an edit that
forgot the version bump. The hash does not re-prompt anyone; only `LEGAL_VERSION` does. Rows
recorded before 5.26.0 have no hash.

### 3.6 `app/` is offline-first

It renders from IndexedDB first and reconciles with the network after. That
shapes several rules:

- Bumping `DB_VERSION` is what creates a new object store; an old tab holding a
  connection blocks the upgrade, which is why the open path handles `blocked`.
- **Brand-scoped stores stamp the session's brand id and a mismatch is a cache
  miss.** Devices are shared; one brand must never see another's cached
  standards, and logout clears those stores.
- **Cached records predate fields added since.** Handle absent and legacy shapes,
  not only null.
- Offline availability comes from the Workbox precache, not from what
  `index.html` preloads.
- **Offline is said, not guessed.** The header's offline icon needs the browser
  offline or the event stream down for 5s, and its tip dates the data from
  brand-scoped sync stamps (`lib/syncStamps.ts`) written after each
  network-to-cache write. Install is captured outside `lib/pwa.ts`
  (`features/install/installPrompt.ts`, imported before React mounts) because that
  file is shared with `admin/`; the account row and one post-calculation toast
  are its only entry points.
- **The calculation history is a separate database** (`${appName}_local`), so it
  never bumps `lib/db`'s `DB_VERSION`: IndexedDB cannot downgrade, and a bump
  would break a rollback on every device. It is device-only and brand-scoped,
  holds client names only for delivered PDFs, and sign-out wipes it. It holds
  calculations and, since 5.20.0, delivered comparisons (a `kind` union; rows
  without `kind` are calculations). `app/README.md` has the session, freeze and
  retention rules.
- **The negotiation outbox is a third database** (`${appName}_outbox`), for the same
  rollback reason, and it is the one store sign-out does not clear: a record queued
  offline must still reach the brand it was made under. Each record is stamped with
  `sessionBrandId` and `NegotiationSyncProvider` skips another brand's; a 400 drops
  the item, a network failure keeps it, and anything older than 30 days is pruned.
- **What's new is device state, not a store**: `whatsNewSeen` and `newFeatures` in
  `localStorage`, with the first-run rule settled in `main.tsx` before the terms gate.

The **service worker** has cost more debugging than anything else here. It is
hand-written (`src/sw.ts`, `injectManifest`) rather than generated, so its
`SKIP_WAITING` listener is attached synchronously; Workbox's generated worker
buries that listener in an async module callback a stopped Android worker never
reaches, which made the update button do nothing at all. It never skips waiting
on its own, because taking over mid-session swaps the precache under a page whose
lazy chunks already resolved to old hashes — the update prompt hands over and
reloads only once the new worker has activated, since a timed reload comes back
on the old precache and re-offers the same update forever. The worker, its
registration (`src/lib/pwa.ts`) and that file's tests are byte-identical across
both apps and diffed in CI; `admin/` once ran a stale fork whose button silently
did nothing. Only the precache list differs — `app/` precaches everything,
`admin/` only enough to install.

### 3.7 `admin/` page structure

A page does not render its own header actions. It calls `usePageHeader(titleKey)`
and portals controls into a slot the layout owns
(`components/layout/PageHeaderContext.tsx`). Below `md` they collapse into icon
triggers over the header row, and only one may be open at a time — a flag in the
provider, not per-component state.

Relatórios › Negociações (`/reports/negotiations`, detail at `/:id`) is the first
report page: lazy and imported by path, an in-house SVG chart, "Comparar com"
previous period or year ago, state in the URL. A non-superuser never sees client
data (the API enforces it; the page hides the controls). Relatórios › Uso
(`/reports/usage`) is the daily-usage report: scorecards, breakdown, and the codes
that have gone quiet.

Breakpoint branching is JavaScript with a single early return, never a CSS
`display` toggle: two mounted copies of a surface stay subscribed to the same
state and each one's `hideOthers()` marks the other `aria-hidden`, so they hide
each other, including the one just clicked.

---

## 4. Running it

```sh
./run                 # postgres + api + app + admin, from the repo root
./run down            # stop everything; port 8080 gets squatted otherwise
```

Per component see each README: `api/` is `./run.sh` (Podman Postgres plus
`go run`) with `./run.sh migrate`; the frontends are `npm run dev`.

| Component | Verification, matching CI |
| --- | --- |
| `api/` | `gofmt -l .`, `go vet ./...`, `go test -race ./...`, `go build ./...` |
| `app/`, `admin/` | `npm run lint`, `check:tokens`, `npm test`, `npm run build`, `check:csp`, `check:sw` |

`check:csp` and `check:sw` read `dist/`, so they follow the build. Note that
`lint` is **not** in either frontend workflow — run it locally. A fourth
workflow, `cross-app-guards-ci.yml`, diffs what the two frontends share
byte-for-byte (`theme/{tokens,semantic,springs,theme.test}.ts`,
`lib/{pwa,pwa.test}.ts`, `sw.ts`) and rejects icon imports outside
`react-icons/md`.

To typecheck a frontend without building use
`./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`; plain `npx tsc --noEmit`
resolves the solution-style `tsconfig.json`, checks nothing and reports success.
That project excludes `src/sw.ts`, whose `WebWorker` lib cannot share a program
with `DOM` — only `npm run build` (`tsc -b`) reaches it.

The `integration`-tagged Go suite needs a real Postgres and is skipped, not
failed, when one is unreachable. A green `go test ./...` therefore does **not**
mean the transactional paths ran.

---

## 5. Deployment and environments

| Component | Platform | Notes |
| --- | --- | --- |
| `api/` | Railway, from `api/Dockerfile` | Migrations run as a pre-deploy command |
| `app/`, `admin/` | Vercel, `vercel.json` each | SPA rewrite plus security headers |
| Database | Postgres on Railway | Goose migrations |
| Object storage | Cloudflare R2 | MinIO locally |
| Email | Resend HTTPS API | Some hosts block outbound SMTP entirely |
| Geo | MaxMind GeoLite2 | Downloaded at startup, refreshed weekly |

**Railway deploys on push and migrations apply before a human looks at them.**
Settle environment variables and any backfill a migration depends on before
pushing, not after.

Migrations are **not** automatic in the image. The Dockerfile is
`ENTRYPOINT ["./main"]` with `CMD ["serve"]`, and `runMigrations` is reachable
only from the `migrate` subcommand — `serve` never migrates. What applies them is
the Railway service's **pre-deploy command**, `./main migrate`. A service without
one boots happily against an unmigrated schema, so that setting is part of
provisioning a new environment, not an optimisation.

Two branches feed deploys. Railway's own branch watcher gives each API service
its branch — `sator-api` on `main`, `dev-sator-api` on `development` — each
rooted at `/api` with watch path `/api/**`. That watcher is the whole mechanism:
`api-ci.yml` has no deploy job. It had one, POSTing a redeploy with `serviceId`
hardcoded to `dev-sator-api` on every branch; besides the wrong target, a forced
redeploy skips both gates below, so it was removed rather than repointed.

`sator-api` also has **Wait for CI** on, so a deployment sits in `WAITING` until
the commit's GitHub Actions finish and is marked `SKIPPED` if *any* of them
fails — a red `app-ci` blocks the API deploy, and nothing alarms. Combined with
the watch path, an `api/` change that lands on a red commit ships only on a later
`api/` commit or a manual **Deploy Latest Commit**. Keep `development`
fast-forwarded to `main` after landing work, or dev serves an old build.

The Pasto Certo reader is a third Railway service, rooted at `/reader` with watch
path `/reader/**`, reached only over the private network. It shares
`READER_TOKEN` with the API, whose `READER_URL` points at it. `reader-ci.yml`
gates it, and a red run there skips `sator-api` deploys like any other workflow.

Each Vercel project builds its own directory; a `vercel.json` `ignoreCommand`
skips `dependabot/*` branches and commits that touch nothing inside the project's
root directory.

The API's major version is the route prefix, `/api/v{major}`, so a major bump is
breaking and forces a frontend redeploy. Root `VERSION` is the source of truth
and `./bump-version.sh` propagates it; never hand-edit the subdirectory copies.

Every environment variable is documented inline in `api/example.env`; the ones
that change behaviour rather than carry credentials are called out in
`api/README.md`.

---

## 6. Operational runbook

**A deploy went out but users still see the old build.** Expected for one
navigation — the new service worker waits rather than taking over mid-session,
and the update prompt is what hands over. Being re-offered the same update
repeatedly means the reload is happening before the new worker activates; check
`src/lib/pwa.ts`. The console line *Service worker ignored SKIP_WAITING; dropping
it and reloading* means the update did land, but through the expensive fallback:
the worker never woke for the message, which should not happen now that `sw.ts`
is hand-written. That line is the signal to reach for a real device.

**Login analytics show no location.** Geo needs `TRUST_PROXY_HEADERS=true` behind
the proxy *and* MaxMind credentials. Private, loopback and carrier-NAT addresses
resolve to nothing by design. The database lives in the container filesystem, so
every deploy re-downloads roughly 60 MB against a free-tier limit of 30 a day — a
crash-looping service will burn the quota.

**"Preencher pelo Pasto Certo" answers `reader_unavailable`.** The API's
`READER_URL` or `READER_TOKEN` is unset, the token differs from the reader's, or
the reader service is down. `pasto_certo_not_loaded` means the page rendered no
tabs within the reader's 30s; Pasto Certo itself may be slow, so retry before
debugging. `pasto_certo_unreachable` means Chromium's navigation itself failed
(a `net::ERR_*` in the reader log): the site is down, not us.
`pasto_certo_page_unrecognised` means a required label is gone: the
site changed, and `internal/pastocerto/mapping.go`'s labels need updating against
a fresh read.

**A seller should no longer have access.** Deleting its code, or deactivating the
seller partner, ends access at the next request or refresh, on every device.
Deactivating the brand's *owner* does not. Changing the code, with the
dialog's revoke box left ticked, ends every session at its next request —
including access tokens already issued.

**Somebody needs a staff account.** Invites are sent from `admin/`. The first
superuser is created at boot from `SUPERUSER_EMAIL` / `SUPERUSER_PASSWORD`; there
is no public registration route and `Register` has no HTTP endpoint.

**An invite email never arrived, or its link expired (48h).** The user's row menu
in `admin/` has *Reenviar convite* for pending users: `POST /users/{id}/invite`
(superuser only, body `appURL` + `lang` like the create call). It writes a new token
and expiry in one statement, so the earlier link dies, then re-sends the mail after
the commit; the response carries `emailSent` as the create call does. An accepted
user answers 409 `user_not_pending`.

**A report carries the bundled MHM and Basso logos instead of the seller's and
brand's own.** Nothing errors — `chrome.ts` catches the failed fetch and stamps the
fallback, and the console line is a `warn`. It is the bucket's CORS policy:
check for `access-control-allow-origin` on a presigned URL with
`curl -D - -H 'Origin: https://www.calculadoraspv.com.br'`, then re-run
`sync-cors` with a temporarily elevated storage token. Confirm `ALLOWED_ORIGINS`
lists the `www.` host first — that is where `app/` actually runs.

---

## 7. Working on this safely

**A green jsdom suite is not evidence for anything involving layers.** Ten
defects on this branch appeared only in a real browser after every test passed —
dismissable layers, focus restoration, stacking, portal timing, paint order.
Anything of that shape has to be driven in Chromium, and service-worker changes
on a real Android device. `docs/STATUS.md` tracks what is still owed one.

**A green local suite is not evidence either, for one specific shape.** Four
tests here have failed on CI while passing locally, every one of them a
synchronous query or assertion racing an async write: a per-item fetch, the
commit that portals `admin/`'s page actions into the header slot, a heavy
sequence left on the 5000ms default, and a `sessionStorage` seed overwritten by
the hook that owns that key. CI's runner is slower, so it loses races the local
machine wins. When a test fails only on CI, find the write it is racing — do not
reach for a retry.

**No test may reach the network.** Both setups stub `fetch` to a 503; a test
that needs a response stubs it itself. Left unstubbed, provider bootstraps
resolved `VITE_API_BASE` for real — `api.example.com.br` on CI, and
`localhost:8080` here, which is a live dev API. A rejection landing after its
file finished is an unhandled rejection, Node turns that into an
`uncaughtException`, and `setup.ts` rethrows what it does not recognise, so the
worker dies: CI reported `64 passed (65)` with every assertion green and no
failing test to look at.

**The two frontends are parallel, not shared.** No shared package, by decision.
Design tokens and the whole PWA update path are duplicated byte-identically and a
CI job diffs them — edit one copy and copy it across, never hand-edit both.
Per-app files (`recipes.ts`, `density.ts`, each precache list) are outside that
guard on purpose. Everything else is duplicated *without* a guard and free to
diverge; that is the design, not neglect.

**Read the theme before styling anything.** Screens use semantic roles from
`theme/semantic.ts`, `textStyle` names and role radii — never hand-picked scale
steps, raw font sizes or pixel radii. A per-app `npm run check:tokens` enforces
this for files listed in `scripts/migrated-files.json`; add a file there in the
same commit that migrates it.

Beyond those, `CLAUDE.md` carries the standing rules and accumulated traps and is
worth one read end to end before the first substantial change. `docs/STATUS.md`
carries what is unfinished, unverified or deliberately parked.
