# Sator — API

Go REST API: Postgres through `pgx` and `sqlc`, Goose migrations, JWT sessions,
SSE broadcasts. It is the source of truth for the platform's business rules —
`app/` and `admin/` mirror them, they don't own them.

Repository conventions, standing rules and known traps live in the root
`CLAUDE.md`; branch state and open debt in `docs/STATUS.md`. The whole-system
document — domain rules, auth, events, deployment, runbook — is
`docs/HANDOFF.md`.

## Commands

```sh
./run.sh                # Podman postgres, then go run ./cmd/api/main.go
./run.sh migrate        # apply pending migrations
./run.sh migrate-status # exit 0 up to date, 1 pending, 2 error
go build ./...
go vet ./...
go test ./...           # add -tags=integration for the Postgres-backed suite
                        # (-p 1, and POSTGRES_SSL=false against the local container)
gofmt -l .
sqlc generate           # after editing internal/db/{migrations,queries}
```

`internal/db/sqlc/` is generated. Never hand-edit it, and never include it in a
refactor's search-and-replace.

## Configuration

Copy `example.env` to `.env` — every variable is documented inline there. The
ones that change behaviour rather than credentials:

| Variable | Effect |
| --- | --- |
| `TRUST_PROXY_HEADERS` | Reads the client address from `X-Real-IP`, which Railway's edge sets. Only true behind a proxy that overwrites it, or the value is attacker-controlled and the per-IP login limit is defeated. `X-Forwarded-For` is never read |
| `ALLOWED_ORIGINS` | CORS *and* CSRF origin allowlist |
| `INVITE_ALLOWED_ORIGINS` | Origins allowed to supply their own `appURL` on an invite, so no deploy's domain is hardcoded here |
| `READER_URL` / `READER_TOKEN` | The Pasto Certo reader (`reader/`) over the private network. Either empty answers every read `reader_unavailable`; it is not a startup failure |
| `MAXMIND_ACCOUNT_ID` / `MAXMIND_LICENSE_KEY` | Both empty disables geo lookup; it is not a startup failure |

## Structure

```text
cmd/api/main.go        # entrypoint and every operator subcommand
config/                # env loading
internal/
├── auth/              # shared JWT, middleware, CSRF, rate limiting
├── cultivar/          # cultivars, details, the accepted species list
├── db/                # migrations, queries, generated sqlc
├── footer/            # the footer's entries: partner or own entries, ordered, at most 4
├── image/             # S3-compatible storage for partner/brand/user images
├── legal/             # server-side record of accepted document versions
├── loginanalytics/    # per-login telemetry rows
├── pastocerto/        # reader client, label mapping and value parsing for "Preencher pelo Pasto Certo"
├── negotiation/       # delivered PDFs and summaries: brand write endpoint, staff reports, CSV
├── reportquery/       # the report query parser (ranges, compare, filters) shared by negotiation and usage
├── usage/             # daily usage ping and staff usage reports
├── my_errors/         # domain errors and their HTTP status mapping
├── partner/           # partners
├── partner_brands/    # codes (a partner selling a brand) and the brand auth system
├── brand/             # brands: the product, owned by a partner
├── server/            # composition root, routes, SSE wiring
├── standard/          # per-brand standards and PMS values
└── user/              # staff users and the staff auth system
```

`cmd/api/main.go` → `server.InitServer` → `MapHandlers` is the composition root.
Everything is wired by hand; there is no DI container. Each domain package is
handler / service / model+mapper / dto.

## Notes a maintainer needs

### Two auth systems, one secret

Staff sessions (`internal/user/auth`) and brand sessions
(`internal/partner_brands/auth`) are separate systems built on the same
`internal/auth`, and they sign with the same JWT secret. Nothing about a valid
signature therefore proves *which* system issued a token: the `subject_type`
claim does, and `RequireSubjectType` is the check that enforces it. Without it a
brand session — obtainable with a guessed 4-digit code — would reach every
admin-only route.

Cookies are scoped to the API host, not the frontend origin, and `www.` and
`admin.` are one site, so one browser sends a staff and a brand session to every
request. That is why `staffOnly` and `brandOnly` build on `RequireAuth` with a
*single* cookie name each, why `/auth/me` and both logout routes are
subject-scoped, and why `handleSessionLogout` clears only its own cookie pair.
Routes open to both read both cookies and choose by audience: an access token's
`aud` is the Origin that signed in or refreshed, `RequireAuth` takes the cookie
issued to the request's Origin, and skips one issued to another (a 401, so that
app refreshes its own). Only with no Origin or no `aud` does the first usable
cookie win.

Adding a third subject type means extending the branching in `routes.go`,
`handleSessionRefresh` and `handleSessionMe` — there is no registry to add to.

### Writes, events and broadcasts

A write is: open a pgx transaction, build a `sqlc.New(tx)` querier, write,
`CreateEvent` in the same transaction, commit, and only then `Broadcast`. A
broadcast before the commit advertises a row that may never exist. Never hold a
transaction open across an external HTTP call; make it before `s.db.Begin`.

Domain errors belong in `internal/my_errors` and must be added to the
`HTTPStatus` switch. Responses carry a machine-readable `code`; both frontends
branch on that and never on message text.

### Codes are credentials

A `partner_brands` row is a code: a seller partner selling a brand. Its 4-digit
`code` is the only credential, so changing it revokes that code's refresh tokens and stamps `partner_brands.sessions_revoked_at` in the
same transaction. `RequireActivePartner` refuses any access token issued before
that stamp with 403 `sessions_revoked`, so an already-issued token dies at its
next request instead of running out its expiry. The stamp is truncated to the
second to match a JWT `iat`, so a sign-in in the revoke's own second is kept.

On refresh, `RefreshAccessToken` mints a new token and only then deletes the
presented one, so a database failure before the delete leaves the client's token
working and the next refresh succeeds. A subject that fails its post-refresh
check therefore cannot be revoked by presenting the cookie value alone — that row
is already gone. Revoking *all* of the subject's tokens is what actually ends
access, and it has to end on every device, not just the one that hit the
endpoint. When that check fails on a database error instead, the handler still
sets the rotated cookie before its 500.

Only a token that is not there, or whose subject is gone, answers 401. `app/`
signs out on a refresh 401, so a database failure answers 500 instead, which the
app treats as transient. Minting a token prunes the subject's expired rows, and
deleting a user deletes its tokens in the same transaction: there has been no
foreign key since migration 00013.

### Footer entries

`footer_entries` is the footer's list, in position order, at most **4** (the 360px footer).
A row is either a *partner entry* (`partner_id` only; name, logo, plate and site are
read live from the partner through `COALESCE` in `ListFooterEntries`, so editing the
partner edits the footer entry) or an *own entry* (its own `name`, `logo_image_id`,
`logo_plate`, optional `website_url`); a `CHECK` allows exactly one shape. An empty
table means the clients show their bundled Basso and MHM — the migration seeds
nothing, so removing every footer entry restores the default.

| Route | Who | Body |
|---|---|---|
| `GET /footer-entries` | staff and brand sessions | — |
| `POST /footer-entries` | staff | multipart: `partner_id`, or `name`, `logo` (file), `logo_plate`, `website_url` |
| `PATCH /footer-entries/{id}` | staff | multipart, own entries only: any of `name`, `logo`, `logo_plate`, `website_url` (empty clears it) |
| `DELETE /footer-entries/{id}` | staff | — |
| `PUT /footer-entries/order` | staff | JSON `{"ids": [...]}`, every footer entry exactly once |

`GET` and `PUT /footer-entries/order` answer `[{id, position, partner_id | null, name,
logo_image_id, logo_plate, website_url | null}]`. Codes: `footer_full`,
`partner_already_in_footer`, `partner_in_footer` (deleting a partner in the footer),
`footer_entry_is_partner` (409); `footer_entry_not_found` (404); `footer_order_mismatch`,
`footer_entry_name_required`, `footer_entry_logo_required`, `footer_entry_shape_invalid` (400).

Every footer write takes one transaction-scoped advisory lock first
(`LockFooterEntries`), which is what keeps the cap, `max(position)+1` and a delete's
renumbering honest under concurrency; `position` is `UNIQUE DEFERRABLE INITIALLY
DEFERRED` so a reorder rewrites every row in one transaction, and positions stay
compact `0..n-1`. Writes emit a `footer_entries` event, and so does `PATCH /partners/{id}`
when that partner is in the footer. `footer_entries` is on the brand sessions' SSE allowlist
because the app's footer is a brand session. A brand session may presign any footer entry
logo (`IsImageVisibleToBrand`), and an own entry's logo counts as referenced for
`CheckImageIsReferenced`; a replaced or deleted own logo is deleted after commit.
`footer_entries.partner_id` is `ON DELETE RESTRICT`: `DeletePartner` checks first and also
maps that FK's constraint name to `partner_in_footer`, not `brand_resold`.

### Negotiations

A negotiation is a delivered quote: a PDF or a plain-text summary (`format` `pdf` or
`summary`, migration `00034`; `delivery` is `shared`/`downloaded` for a PDF and
`shared`/`copied` for a summary, enforced by a check constraint and by validation).
Rows live in `negotiations`, plus `negotiation_items` at position 0 and, for a
comparison, 1 (migration `00031`). The seller is snapshotted
(`code`, `partner_name`, `brand_name`), the FKs are `ON DELETE SET NULL`, and a
statement-level trigger deletes rows older than 5 years from `received_at`.
Each row is one *send*; reports count *quotes* (migration `00035`): the API stores
`quote_key`, a sha256 of partner brand, kind, currency and each item's area and
`calculation.form`, and the `negotiation_quotes` view folds sends sharing it into one
row dated by the first send, named by the latest send that names a client, with the
latest delivery of the quote's own format. A changed form or area is a new quote; so is the
same quote in another language, since the currency changes. The client is not hashed, so a
summary joins its PDF, and the identical quote sent to two clients counts once.

| Route | Who | Notes |
|---|---|---|
| `POST /negotiations` | brand session (`brandOnly`) | `format` is required (`pdf`\|`summary`); id is device-generated: 201 new, 200 the caller's own duplicate (no second event), 409 `negotiation_id_conflict` if another code holds it; names over 200 characters are cut, not refused |
| `GET /reports/negotiations/summary` | staff | totals, compare totals, series, granularity |
| `GET /reports/negotiations/breakdown` | staff | `dimension=brand\|partner\|code\|city\|state\|cultivar\|client`, 25 per page |
| `GET /reports/negotiations`, `/{id}`, `/export` | superuser | list (one row per quote, with `sends` and `last_delivered_at`), full record (any send's id resolves to its quote, with `sends` and `deliveries`), CSV |
| `POST /reports/negotiations/{id}/anonymize`, `POST /reports/negotiations/anonymize?client=` | superuser | clear names; the first takes every send of that quote, the second every record of that client |

Every report route is `staffOrForbidBrand` (a brand session gets 403, never 401),
and the superuser check lives in the service: it reads the user from the database
per request, so a demotion takes effect at once, and a non-superuser gets
`ErrForbidden` on the `client` filter and dimension and `clients: null` in totals.
Query params: `from`, `to`, `compare_from`, `compare_to` (YYYY-MM-DD, each range at
most 3 years), optional `brand_id`, `partner_id`, `state`, `client`. Errors:
`invalid_negotiation` and `invalid_report_query` (400).

Rules worth knowing: day and month buckets are `America/Sao_Paulo` on
`delivered_at`; a comparison counts by item 0 only; BRL (seller language `pt`) and
USD are never converted; a negotiation without an area counts in `no_area` with 0 kg;
`delivered_at` is clamped into the last 30 days so a wrong device clock loses nothing.
Geo comes from the request IP at receipt (looked up before `s.db.Begin`) and the IP is
never stored. Reports count a summary like a PDF (count, volume, value), and a quote sent as both once, with `format` `pdf`. The CSV is `;`-separated with a BOM, one row per item of each quote, has `Formato`, `Envios` and `Último envio` after `Entrega`, shows `kind`/`delivery`/`format` in Portuguese (`Cálculo`, `Compartilhado`, `Baixado`, `Copiado`, `PDF`, `Resumo`; an unknown code passes through), and a cell
starting with `=`, `+`, `-`, `@`, tab or CR gets a leading `'`. `negotiations` is not
on the brand sessions' SSE allowlist.

### Usage

`usage_days` holds one row per code, device and `America/Sao_Paulo` day (migrations
`00032`, `00033`); the server's day is the ping's day, geo comes from the request IP and the
IP is never stored. Each row snapshots the code, and deleting a code only nulls the link, so
its usage still folds and reports under that code; a rename moves every usage store to
the new code (trigger on `partner_brands`). A statement-level trigger folds each
complete month into `usage_monthly_codes` and `usage_monthly_places` (no device), claiming
it in `usage_rollup_months` with `ON CONFLICT DO NOTHING RETURNING`, then purges raw rows
older than six months. `usage_claim_horizon` holds a month back until the 2nd of the next,
so a ping committed just past midnight still lands in its month.

A code with `is_test` (migration `00037`) is left out of every usage and negotiation report
query, at read time, so the flag reaches its past and can be undone; the negotiation detail and
anonymisation still find its rows. A `BEFORE DELETE` trigger on `partner_brands` deletes a test
code's negotiations and usage rows with it, since a deleted code's rows otherwise stay unlinked.
A test code signs in only inside a ten-minute, one-login window staff open with
`POST /partner-brands/{id}/unlock-login` (409 `not_test_code` for any other code); locked, it
answers as a wrong code. Its logins are not recorded and its login breakdown reads empty.

| Route | Who | Notes |
|---|---|---|
| `POST /usage/ping` | brand session (`brandOnly`) | body `{device_id}`; 204, no event |
| `GET /reports/usage/summary` | staff | totals (`pdfs_sent` and `summaries_sent`: every send, not deduplicated by quote), compare totals, series, granularity, `rollup` flags |
| `GET /reports/usage/breakdown` | staff | `dimension` incl. `device_type`, `os` (raw window only) |
| `GET /reports/usage/inactive` | staff | codes with no ping in the period |

All report routes are `staffOrForbidBrand` and open to every staff user. Query params
are `reportquery`'s, as for negotiations. A range reaching past the raw window reads the
rollups: `active_devices`/`devices` are null, granularity is forced to `month`, a range
starting mid-month reads the whole month (hence `rollup`), and `device_type`/`os` answer
`invalid_report_query` (400). Ping errors: `invalid_usage_ping` (400). Nothing caps the
device ids per code.

### Species are not parsed

`internal/cultivar/species.go` holds the 19 accepted binomials. `species_genus`
is a trade name, not the binomial's first word — it diverges for
Urochloa/Brachiaria and Megathyrsus/Panicum. Never parse the binomial; read the
field, or `GET /cultivars/species`. Genus and label come from `LookupSpecies` at
map time and are never stored. `species: ""` normalizes to `NULL` on both writes.

### Pasto Certo reads

`POST /pasto-certo/read` answers what one Pasto Certo page says, mapped onto the
details fields, and saves nothing. The page needs a browser, so the API calls the
`reader/` service and waits up to 45s; the handler extends its own write deadline
past `SERVER_WRITE_TIMEOUT` for that one route. `AllowedURL` runs here as well as
in the reader, so a bad paste never wakes a sleeping service.

Labels are matched exactly as the site shows them (`mapping.go`). A missing
*required* label fails the read: that is the site changing shape. Any other
absent label goes in `missing`, and a value the parsers cannot read goes in
`unrecognised` with its raw text, never a guess. `testdata/` holds three live
reads from 2026-10-20; when the site changes, refresh them from a real read.

Errors: `pasto_certo_url_invalid` (400), `reader_unavailable` (503),
`pasto_certo_unreachable` (502), `pasto_certo_not_loaded` (504),
`pasto_certo_page_unrecognised` (502). A 5xx
keeps its `code`; only the message is masked.

### Operator commands

`sync-cors` writes the bucket's CORS policy and needs an R2 token with "Admin
Read & Write", one tier above the "Object Read & Write" scope the running server
uses. Swap in elevated `STORAGE_ACCESS_KEY` / `STORAGE_SECRET_KEY` for that
invocation only.

It writes `ALLOWED_ORIGINS` verbatim, GET only, and replaces whatever the
dashboard holds — so a policy edited by hand survives only until the next run.
Origins match as exact strings: `app/` is served from
`www.calculadoraspv.com.br`, and an allowlist with just the apex leaves the PDF
watermark falling back to the bundled logos with nothing but a console warning.

The policy has a second consumer since 5.2.0. `admin/`'s logo preview samples a
logo's pixels through a canvas to measure contrast, so the console's own origin
belongs in `ALLOWED_ORIGINS` too. Left out, the preview still opens and the plate
is still selectable — only the measured numbers go missing.

### The logo plate

`partners.logo_plate` and `brands.logo_plate` are `'light'` or `'dark'`,
`NOT NULL DEFAULT 'light'`, because uploaded artwork is fixed ink: a wordmark
drawn in white vanishes on the light plate every surface used before. Validate
through `image.ResolveLogoPlate`, never a struct tag — the frontends branch on
`ErrInvalidLogoPlate`'s code, and a validator failure carries none. Call it
**before** `s.img.UploadAndSave` in both create paths, or a rejected plate leaves
an orphan object in the bucket.

A nil pointer means the field was omitted and the existing value stands; an empty
string is a malformed request, not an omission. The brand's column also rides the
`partner_brands/auth` DTO, which is a separate mapper from the admin one — `app/`
reads the session brand there and would otherwise never learn the plate.

### GeoIP on a read-only image

The container runs as `appuser` in a root-owned `/app`, so anything that writes
to disk needs its directory created and chowned in the `Dockerfile`.
`internal/geoip` downloads a MaxMind database at startup and refreshes it weekly;
without that chown it fails silently. Private, loopback and CGNAT addresses
short-circuit to empty rather than erroring, so behind a proxy
`TRUST_PROXY_HEADERS=true` is what makes any of it resolve.

### Testing reach

There is no fake querier and no pgx-transaction harness. Anything past
`s.db.Begin` is testable only through the `integration`-tagged
`internal/testutil` harness against a real Postgres; unit tests target extracted
pure functions instead. Treat an untagged green suite as covering the pure layer
only.

`api/.env` points at the hosted database (`POSTGRES_SSL=true`) and the local
container speaks no TLS, so run the integration block with `POSTGRES_SSL=false`.
The suite uses a `<POSTGRES_DB>_test` database; strip the quotes from
`POSTGRES_DB` when deriving its name.

`GET /partners` is wrapped by `staffOrForbidBrand`: a brand session gets 403, not
401, because an installed app rotates its refresh token on every 401.

## Deployment

Railway, from `Dockerfile`. Migrations run on deploy, so settle environment keys
and any backfill before pushing. API major version drives the route prefix
`/api/v{major}`, which means a major bump is breaking and forces a frontend
redeploy.

They run because the service is configured with the pre-deploy command
`./main migrate` — not because the image does it. `CMD` is `["serve"]`, and
`serve` never calls `runMigrations`. Provisioning a new environment means setting
that command, the `POSTGRES_*` and `GOOSE_*` variables, and `JWT_SECRET`, which
is the only variable whose absence is fatal (`config.go`, `minJWTSecretBytes`).
Everything else degrades silently: no `STORAGE_*` means images fail, no
`READER_URL` means "Preencher pelo Pasto Certo" fails, no MaxMind credentials means no
geo. A healthcheck stays green through all of it.
