# Sator — system handoff

Written for a developer who has never seen this repository, has no access to its
conversation history, and has to maintain and change it safely. It covers what
the product does, the rules it enforces, how the three components fit together,
and what will bite you. It deliberately does not transcribe code you can read:
where a file is the authority, this document names it and says what to look for.

Per-component detail lives in `api/README.md`, `app/README.md` and
`admin/README.md`. Repository conventions and standing rules live in the root
`CLAUDE.md`; the current branch's state and open debt in `docs/STATUS.md`.

---

## 1. What the product is

Sator calculates **SPV — Sementes Puras Viáveis** (pure viable seeds) for
forage-seed buyers in Brazilian agriculture. A seed lot's label carries purity,
viability, germination and a thousand-seed weight; from those, and the buyer's
sowing rate, Sator answers the question that actually decides a purchase: how
many viable seeds and established plants land per square metre, per linear
metre, and what the hectare costs.

There are two applications and one backend:

- **`app/`** — the customer application. Calculator, cultivar catalogue, a
  side-by-side comparison of two calculations, and PDF reports. Installable,
  offline-capable, phone-first.
- **`admin/`** — the staff application. Cultivars and their agronomic details,
  partners and their brands, per-brand standards and PMS tables, users and
  roles, brand login analytics.
- **`api/`** — Go. The source of truth for every business rule below. Both
  frontends mirror rules for the sake of the interface; none of them owns one.

Customers do not have accounts in the usual sense. A **partner brand** signs in
with a four-digit code, and that brand session is the identity behind everything
the customer application does. There is no public self-registration, no payment
processing, no multi-tenancy beyond partner/brand, and no native mobile app.
Treat all four as out of scope unless someone explicitly puts them back in.

Product-facing text is Portuguese. Code — identifiers, database objects, routes
— is English. The interface ships in Portuguese, English and Spanish, and
Portuguese is the source language, not a translation target.

---

## 2. The domain rules

These are the rules that make the product what it is. Each is enforced in `api/`;
the frontends reproduce some of them for immediacy, and that duplication is
deliberate, not an accident to consolidate.

### 2.1 The SPV calculation

`app/src/features/calculator/utils/spvCalculations.ts` is the authority, and it
is small enough to read in full. In outline, from a lot's PMS (thousand-seed
weight, grams), purity, viability, germination, sowing rate (kg/ha), row spacing
and price:

```
pure seeds per gram          = (1000 / PMS) × purity
pure viable seeds per gram   = pure seeds per gram × viability
pure viable seeds per m²     = pure viable seeds per gram × kg/ha × 0.1
established plants per m²    = pure viable seeds per m² × germination
investment per hectare       = price per kg × kg/ha
```

Two properties matter more than the arithmetic:

- **Nothing rounds before a view formats it.** `computeRawResults` returns raw
  numbers and the comparison feature derives its metrics from the same function,
  so the table and the report can never disagree. Money is the one exception: it
  is fixed to two decimals, because a floating-point artefact in a currency
  string reads as a bug to a customer.
- **Per-linear-metre figures depend on row spacing** and are therefore only
  comparable between two inline sowings. The comparison feature drops them
  entirely when the two sides used different methods.

### 2.2 PMS, standards and where a number comes from

PMS is a property of a seed lot, not of a cultivar, so Sator lets a brand record
the values it works with. A **standard** is a named table of PMS values, owned by
a partner brand, holding one value per cultivar. In the calculator, picking a
standard fills the PMS in automatically.

Three cases, and the third is the one that causes bugs:

1. The standard has a recorded PMS for this cultivar — use it, read-only.
2. The user picks the explicit "Other" option — the field is editable.
3. **The standard exists but has no value recorded for this cultivar** — also
   editable, and this is a normal, expected state, not an error.

Case 3 has broken twice. The rule is: whether the field is editable is derived
fresh from the form, the cultivar and the standards list on every render — never
from whether a previously typed value happens to be null, which only ever
resynchronises when the *standard* changes and goes stale the moment the
*cultivar* changes.

Standards can be **shared** or **copied** between brands, and the difference is
the whole feature:

- **Share** points two standards at one `pms_set`. Editing a value on either
  side changes both, live.
- **Copy** forks the values into a new set at creation. Later edits to the source
  never reach the copy.

Detaching a shared standard forks it onto a new set with the current values and
clears the sharing on both sides. Deleting one side of a shared pair must not
take the set with it — the set dies only with the last standard pointing at it.
Deleting a *brand*, by contrast, cascades in the database and bypasses the
service's own orphan cleanup, so any other brand still on that shared set has to
keep working. The integration tests in `api/internal/server/integration_test.go`
enumerate these as numbered scenarios; read them before changing the feature.

### 2.3 BRS cultivars and watermark licensing

BRS cultivars are EMBRAPA-restricted material. Not every brand is licensed to
sell them, and a report for a BRS cultivar must carry the logos of a brand that
*is*.

Resolution, in `api/internal/partner_brands`, is: the session's own brand when it
is licensed (`can_sell_brs`), otherwise the single brand designated as the
default BRS brand. If neither exists, resolution **fails** rather than falling
back to the session's brand — an unlicensed watermark on a BRS report is exactly
the failure this feature exists to prevent, so PDF generation aborts instead.
The same resolution decides which standards a BRS calculation uses, so the
standards and the logo can never disagree about which brand is carrying the
cultivar.

Two consequences worth knowing before you touch it:

- At most one brand can hold the default at a time (a partial unique index), so
  granting it strips the current holder inside the same transaction.
- A database check constraint forbids a brand being the default without being
  licensed. `admin/`'s form mirrors that client-side so unchecking the licence
  cannot leave a state the backend would reject.
- `app/` fetches BRS standards **network-first**, unlike everything else, because
  a licence revocation must never be served from cache. Licence changes broadcast
  on the `partner_brands` SSE entity — not `brand_standards` — which is what
  triggers the refetch.

### 2.4 Species

`api/internal/cultivar/species.go` holds the nineteen accepted binomials. The
trap is that **the displayed genus is a trade name, not the binomial's first
word**. Brazilian agriculture and the seed bag still say *Brachiaria* and
*Panicum* where taxonomy says *Urochloa* and *Megathyrsus*. Both names are stated
per entry.

Never derive a genus by splitting the binomial: read the field, or call
`GET /cultivars/species`. Genus and label are resolved at map time and never
stored. An empty species normalises to `NULL` on write.

### 2.5 Cultivar detail text and translation

Two free-text agronomic fields — growth form and usage — are stored **per
locale** (`*_pt`, `*_en`, `*_es`, plus a `*_source_lang` column) and filled by
DeepL on every write. Staff type one language; the API detects which and
translates into the other two. The request carries one plain string, deliberately
never per-locale fields, so the interface cannot bypass detection.

- A nil field pointer leaves the columns alone (`COALESCE`); a non-nil empty
  string clears them. Sending `null` where you meant "clear" is a real bug this
  codebase has already shipped once.
- The edit form reloads the language the staff member actually typed, so editing
  round-trips through their own words rather than a translation of them.
- **Both frontends must handle a bare string** where they expect the localized
  object: that is a record cached before this feature existed, and it is
  Portuguese.
- Rows that predate the feature are filled by the `backfill-translations`
  operator command — see `api/README.md`, which explains why it must never exit
  non-zero.

---

## 3. How the pieces fit

### 3.1 Backend shape

`cmd/api/main.go` → `server.InitServer` → `MapHandlers` is the composition root.
Everything is wired by hand; there is no dependency-injection container, and
adding a dependency means adding it there. Each `internal/<domain>/` package is
handler / service / model+mapper / dto.

Database access is `pgx` with `sqlc`-generated queries. `internal/db/sqlc/` is
generated — never hand-edit it, and never sweep it up in a rename.

Every write follows one shape: open a transaction, build a querier on it, write,
record an event in the same transaction, commit, and only then broadcast. A
broadcast before the commit advertises a row that may not exist. External HTTP
calls — DeepL, in practice — happen *before* the transaction opens, never inside
it.

Domain errors live in `internal/my_errors` and must be added to the `HTTPStatus`
switch. Responses carry a machine-readable `code`, and both frontends branch on
that code, never on message text.

### 3.2 The two auth systems

There are two, they are not interchangeable, and they share one JWT secret:

- **Staff** (`internal/user/auth`) — email and password, used by `admin/`.
  Superuser is a plain flag on the user row.
- **Partner brand** (`internal/partner_brands/auth`) — a four-digit code, used by
  `app/`.

Because both sign with the same secret, a valid signature proves nothing about
*which* system issued a token. The `subject_type` claim does, and
`RequireSubjectType` is what enforces it. Without that check a brand session —
obtainable by guessing one of ten thousand codes — reaches every admin route.
This is the single most important invariant in the codebase.

Cookies are scoped to the API host rather than the frontend origin, so one
browser can hold a staff and a brand session simultaneously against the same API,
and in dev both apps do exactly that. Hence: separate cookie names per system,
middleware that reads a single cookie name rather than trying both, and
subject-scoped session endpoints. Adding a third subject type means extending
the branching in `routes.go`, `handleSessionRefresh` and `handleSessionMe` — no
registry to add to.

A brand's code is its only credential, so rotating it revokes that brand's
refresh tokens in the same transaction. Already-issued access tokens live out
their short expiry, so a sign-out lands at the next refresh rather than
instantly. Deactivating a partner ends its brands' access on every device: the
rejection path revokes every refresh token for that subject, not just the one
presented.

Brute force is held off by an in-memory per-key rate limiter plus a global
counter. The global one is the backstop, because `X-Forwarded-For` is
attacker-controlled unless a trusted proxy overwrites it — which is exactly what
`TRUST_PROXY_HEADERS` decides. Turning it on without such a proxy in front makes
the per-IP limit resettable at will.

### 3.3 Events and SSE

Writes record an event row and broadcast it over SSE (`internal/sse`). A payload
carries only identifiers — id, type, entity, who, when — never data. Clients use
it as a signal to refetch data they were already authorised to read.

Brand sessions see a restricted subset of entities; staff see everything. Two
things to remember:

- SSE is **live-only**. A client that was offline when an event fired never
  catches up. Anything that must survive a disconnect needs its own reconciliation
  on mount.
- The broadcast string in the backend and the entity string a frontend checks
  against are maintained separately and are easy to typo apart. A mismatch fails
  silently — nothing errors, the screen just never updates.

### 3.4 Images

Partner logos, brand logos and user avatars go through `internal/image` to
S3-compatible storage (Cloudflare R2 in production, MinIO locally). Uploads are
deduplicated by SHA-256, so two entities can share one stored object and deleting
one must not remove the file from under the other.

There is no public URL. A client resolves an id to a short-lived presigned URL,
singly or in a batch. Reading those bytes with `fetch` — which the PDF watermark
does — requires a CORS policy on the bucket, and writing that policy needs a more
privileged token than the running server has. See "Operator commands" in
`api/README.md`.

### 3.5 `app/` is offline-first

The customer application renders from IndexedDB first and reconciles with the
network afterwards. That shapes several rules:

- Bumping `DB_VERSION` is what creates a new object store; an old tab holding a
  connection open blocks the upgrade, which is why the open path handles
  `blocked` explicitly.
- **Brand-scoped stores stamp the session's brand id, and a mismatch is a cache
  miss.** Devices are shared; one brand must never see another's cached
  standards, and logout clears those stores.
- **Cached records predate fields added since.** Handle absent and legacy shapes,
  not only null.
- Offline availability comes from the Workbox precache, not from what
  `index.html` happens to preload.
- The service worker never skips waiting on its own: taking over mid-session
  swaps the precache under a page whose lazy chunks already resolved to old
  hashes. The update prompt hands over and reloads only once the new worker has
  actually activated — a timed reload comes back on the old precache and
  re-offers the same update forever.

### 3.6 `admin/` page structure

A page does not render its own header actions. It calls `usePageHeader(titleKey)`
and portals its controls into a slot the layout owns
(`components/layout/PageHeaderContext.tsx`). Below `md` those controls collapse
into icon triggers that expand over the header row, and only one may be open at a
time — a flag in the provider, not per-component state.

Breakpoint branching is done in JavaScript with a single early return, never a
CSS `display` toggle. Two mounted copies of a surface both stay subscribed to the
same state, and each one's `hideOthers()` marks the other `aria-hidden` — they
end up hiding each other, including the one just clicked.

---

## 4. Running it

```sh
./run                 # postgres + api + app + admin together, from the repo root
./run down            # stop everything; port 8080 gets squatted otherwise
```

Per component, see each README. In short: `api/` is `./run.sh` (Podman Postgres
plus `go run`) with `./run.sh migrate`; the frontends are `npm run dev`.

Verification commands, matching CI:

| Component | Commands |
| --- | --- |
| `api/` | `gofmt -l .`, `go vet ./...`, `go test ./...`, `go build ./...` |
| `app/`, `admin/` | `npm run lint`, `npm run check:tokens`, `npm test`, `npm run build`, `npm run check:csp` |

To typecheck a frontend without building, use
`./node_modules/.bin/tsc --noEmit -p tsconfig.app.json`. Plain `npx tsc --noEmit`
resolves the solution-style `tsconfig.json`, checks nothing, and reports success.

The `integration`-tagged Go suite needs a real Postgres and is skipped — not
failed — when one is unreachable. A green `go test ./...` therefore does **not**
mean the transactional paths were exercised.

---

## 5. Deployment and environments

| Component | Platform | Notes |
| --- | --- | --- |
| `api/` | Railway, from `api/Dockerfile` | Migrations run on deploy |
| `app/`, `admin/` | Vercel, `vercel.json` each | SPA rewrite plus security headers |
| Database | Postgres on Railway | Goose migrations |
| Object storage | Cloudflare R2 | MinIO locally |
| Email | Resend HTTPS API | Some hosts block outbound SMTP entirely |
| Geo | MaxMind GeoLite2 | Downloaded at startup, refreshed weekly |

**Railway deploys on push and migrations apply before a human looks at them.**
Settle environment variables and any data backfill a migration depends on before
pushing, not after.

The API's major version is the route prefix, `/api/v{major}`. A major bump is
therefore breaking and forces a frontend redeploy. The root `VERSION` file is the
source of truth and `./bump-version.sh` propagates it; never hand-edit the copies
in subdirectories.

Every environment variable is documented inline in `api/example.env`. The ones
that change behaviour rather than merely carrying credentials are called out in
`api/README.md`.

---

## 6. Operational runbook

**A deploy went out but users still see the old build.** Expected for one
navigation: the new service worker waits rather than taking over mid-session.
The update prompt is what hands over. If users are re-offered the same update
repeatedly, the reload is happening before the new worker activates — that is the
bug this code was written to avoid, so check `src/lib/pwa.ts` first.

**Login analytics show no location.** Geo needs `TRUST_PROXY_HEADERS=true` behind
the proxy *and* MaxMind credentials. Private, loopback and carrier-NAT addresses
resolve to nothing by design, and the database lives in the container filesystem,
so every deploy re-downloads roughly 60 MB against a free-tier limit of 30 per
day. A crash-looping service will burn that quota.

**Cultivar text saves but is not translated.** Check the DeepL key's tier against
`DEEPL_BASE_URL`: free keys end in `:fx` and work only against `api-free`, paid
keys only against `api`, and either crossed returns 403.

**A brand should no longer have access.** Deactivating its partner ends access at
the next request or refresh, on every device. Changing the brand's code revokes
refresh tokens immediately; already-issued access tokens run out their short
expiry.

**Somebody needs a staff account.** Invites are sent from `admin/`. The first
superuser is created at boot from `SUPERUSER_EMAIL` / `SUPERUSER_PASSWORD`; there
is no public registration route, and `Register` has no HTTP endpoint.

**Images 404 or the PDF watermark is missing.** The bucket's CORS policy is what
lets the browser read presigned bytes with `fetch`. Re-run the `sync-cors`
command with a temporarily elevated storage token.

---

## 7. Working on this safely

Three habits matter more than any individual rule here.

**A green jsdom suite is not evidence for anything involving layers.** Ten
defects on this branch appeared only in a real browser after every test passed —
dismissable layers, focus restoration, stacking, portal timing, paint order.
Anything of that shape has to be driven in Chromium. `docs/STATUS.md` tracks what
is still owed one.

**The two frontends are parallel, not shared.** There is no shared package by
deliberate decision. Design tokens are duplicated byte-identically across both
apps and a CI job diffs them — edit one copy and copy it across, never hand-edit
both. Per-app files (`recipes.ts`, `density.ts`) are outside that guard on
purpose.

**Read the theme before styling anything.** Screens use semantic roles from
`theme/semantic.ts`, `textStyle` names and role radii — never hand-picked scale
steps, raw font sizes or pixel radii. A per-app `npm run check:tokens` enforces
this for files listed in `scripts/migrated-files.json`; add a file to that list in
the same commit that migrates it.

Beyond those: `CLAUDE.md` carries the standing rules and the accumulated traps,
and it is worth reading once end to end before the first substantial change.
`docs/STATUS.md` carries what is presently unfinished, unverified or deliberately
parked.
