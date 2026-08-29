# Login Analytics: Active Sessions + Historical Login Telemetry

## Problem

Items 1 and 2 from `docs/superpowers/2026-07-27-deferred-feature-requests.md`, brainstormed together per that file's own note (same event source, same pipeline). **That file has since been retired and deleted** — it survives only in history (`git show 6545ac0:docs/superpowers/2026-07-27-deferred-feature-requests.md`), so this spec is now the only live record of these two requests. Two related but distinct asks from Samuel:

1. "How many users a brand has logged in" — clarified in that doc as **currently active/concurrent sessions per brand**, not a lifetime login count and not a login-events-over-time chart.
2. Telemetry to guide development: approximate geo location, browser, OS, device type — collected once per login, retained historically so it can answer questions like "what fraction of logins are mobile" months from now, not just "who's online right now."

Both need a live per-brand active count in the admin UI, plus a historical log the first doesn't provide (a live/expiring session concept has no memory of sessions that already ended).

## Non-goals

- Staff/admin login analytics — this is `partner_brands/auth` (the customer `app`) only. Staff logins are a separate, lower-volume audience with no per-brand grouping.
- GPS/precise location — browser Geolocation always prompts for permission; explicitly out of scope per Samuel ("without asking for permission for the gps"). IP-based city/state/country is the ceiling.
- Live SSE push for the active-session count — expiry is passive/time-based (no code path runs when a token simply expires), so a push could only ever cover the login half. The count is queried fresh on demand instead (see Backend section).
- Deduplicating/upserting login events by "same device" — there's no reliable device-fingerprint in this codebase (brand-code auth has no persistent per-browser ID), and IP+User-Agent heuristics would either wrongly merge different people behind shared IPs or wrongly miss real repeats when a mobile IP changes. One row per login is standard shape for an analytics log, not redundant data — see the Non-goals rationale recorded during brainstorming.
- Per-device session management (listing/naming/force-logging-out one specific device). The "full session table with heartbeat" alternative considered during brainstorming would enable this, but it's more machinery than asked for now — a natural future extension if that need ever comes up, not part of this spec.
- Any change to `internal/auth`'s refresh-token rotation semantics.
- Retention/cleanup of `login_analytics_events` rows. Volume is bounded by actual login frequency (a B2B calc tool, not a consumer app), so Postgres won't notice a few thousand narrow rows a year. If row count is ever actually a problem, a retention-window cleanup job is a small later addition — not built preemptively here.

## Backend

### Live active-session count — no new table

`refresh_tokens` (subject_id, subject_type, expires_at) already is this codebase's session record — `AuthService.RevokeRefreshToken`'s own doc comment calls it "a single session/device," and `RevokeAllRefreshTokensBySubject` calls it logging out of "ALL sessions/devices." For `partner_brands/auth`, `subject_id` is the *brand's* ID (the 4-digit code is shared by that brand's users), so:

```sql
SELECT COUNT(*) FROM refresh_tokens
WHERE subject_id = $1 AND subject_type = 'partner_brand' AND expires_at > now();
```

...is exactly "how many concurrent sessions this brand currently has." Add a new sqlc query (`internal/db/queries/refresh_tokens.sql`) and a thin `PartnerBrandService` method wrapping it. Fold the count into the existing brand-list response (`PartnerBrandResponse` gains `active_sessions int`) via a `LEFT JOIN`/aggregate subquery in the list query itself (`ListPartnerBrands`, `ListPartnerBrandsByPartnerID`) — one query per list request, not N+1 per-brand lookups — so the admin Brands page gets it for free on the request it already makes.

### Historical log: new `login_analytics_events` table

Named to avoid confusion with the existing `events` table (SSE/domain-change audit log, `created_by UUID NOT NULL REFERENCES users(id)` — assumes a staff actor, which a brand-code login isn't). This is an unrelated, purely analytical table with no FK to `users`. New goose migration in `internal/db/migrations/` (next sequential number):

```sql
CREATE TABLE login_analytics_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subject_id UUID NOT NULL,
    subject_type VARCHAR(50) NOT NULL,
    ip TEXT,
    geo_city TEXT,
    geo_state TEXT,
    geo_country TEXT,
    browser TEXT,
    os TEXT,
    device_type TEXT,
    client_timezone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_login_analytics_events_subject ON login_analytics_events(subject_id, subject_type);
```

`subject_type` is carried even though only `'partner_brand'` is populated today, matching the polymorphic shape `refresh_tokens` already uses (see `00013_make_refresh_tokens_polymorphic.sql`) in case staff analytics is ever separately greenlit later.

One `INSERT` per successful `PartnerAuthService.Login()` call, **after** tokens are generated — best-effort: a geo-lookup or insert failure is logged, not returned as an error, since the login itself already succeeded and analytics shouldn't be able to block it. No pgx transaction needed (auth writes in this codebase already aren't wrapped in the domain-write tx+`events`-row pattern that `internal/standard` etc. use — that pattern is for user-facing domain entities, not session bookkeeping).

New package `internal/loginanalytics`:
- `ParseUserAgent(ua string) (browser, os, deviceType string)` — wraps a small Go UA-parsing library (e.g. `mileusna/useragent`; no dependency exists yet, confirmed via `grep -i geoip\|maxmind go.mod` returning nothing).
- `Recorder` — holds the sqlc querier, exposes `RecordLogin(ctx, subjectID, subjectType, ip, ua, clientTimezone string)` which parses the UA, calls the geo lookup, and inserts the row.

### Geo lookup: `internal/geoip`

Wraps `oschwald/geoip2-golang` reading a local `GeoLite2-City.mmdb` file from disk — no per-request third-party network call, no user IP ever leaves the platform.

- New config fields (`config.Config`): `MaxMindAccountID`, `MaxMindLicenseKey` (both from env; add `MAXMIND_ACCOUNT_ID` / `MAXMIND_LICENSE_KEY` to `example.env`, empty by default so geo lookup degrades to "unavailable" rather than failing startup when unset — e.g. in local dev without credentials).
- `Updater` struct: on construction, downloads the `.mmdb` if missing, then runs a `time.NewTicker(7 * 24 * time.Hour)` goroutine that re-downloads and atomically swaps the in-memory reader. No separate Railway service, no shared volume between services — the same API container that reads the file also refreshes it.
- `Lookup(ip string) (city, state, country string, err error)` — thin wrapper over the geoip2 reader; returns empty strings (not an error) for private/reserved IPs (localhost, LAN ranges common in dev) so local testing doesn't constantly log lookup failures.
- Accuracy caveat (for anyone reading this later): MaxMind's own published accuracy is ~99.8% at country level but meaningfully looser at city level — commonly within ~50km only about half the time, worse for mobile-carrier IPs where carrier-grade NAT often reports the carrier's regional hub rather than the user's actual location. Store city, but the admin UI must visibly label it as approximate (see UI section) — this is a documented product decision, not an oversight.

### Client timezone

`LoginRequest` (`internal/partner_brands/auth/dto.go`) gains an optional `ClientTimezone string` field. The `app` sends `Intl.DateTimeFormat().resolvedOptions().timeZone` (zero permission prompt, zero cost) in the login POST body. Used only as a cross-check signal against the IP-geo guess (e.g. IP says São Paulo but timezone says `America/Manaus` — a red flag that the IP guess is off), not stored as a location claim on its own.

### Handler wiring

`PartnerAuthHandler.Login` already computes `clientIP` (for rate limiting) and has `r.UserAgent()` available for free. Pass both plus `req.ClientTimezone` into `PartnerAuthService.Login`, which — after successfully generating tokens — calls `loginanalytics.Recorder.RecordLogin(...)` (non-blocking to the response; errors logged via the existing logger, not surfaced to the client).

## Admin UI — folded into the Brands page

No new nav item or route.

- **Live count badge**: each brand card in `BrandsGrid.tsx` gets a small always-visible badge near the brand code (e.g. a status dot + count) showing `active_sessions` from the brand-list response described above. Refetched whenever the Brands page loads (same cadence as the rest of that page's data) — not SSE-pushed, per the Non-goals rationale.
- **Analytics dialog**: a new icon button in each card's existing action row (alongside Standards/Edit/Delete) opens a new `BrandAnalyticsDialog`, structurally mirroring `PmsGrid.tsx`'s standalone `Dialog.Root` pattern (own component, `standard`-style `brand: PartnerBrand | null` prop driving open state). Shows the historical breakdown for that brand from `login_analytics_events`: a browser/OS/device-type distribution table and a geo list (country/state/city), with city visibly labeled approximate in the UI copy (e.g. a muted "(approximate)" suffix or an info tooltip) — table-first for this initial cut, matching this admin's existing table-heavy style (`PmsGrid`, `UsersTable`); chart treatment is a natural follow-up via the `dataviz` skill, not required for v1.
- New read endpoint backing the dialog: `GET /partnerbrands/{id}/login-analytics` → aggregated counts grouped by browser/os/device_type and by geo_country/geo_state/geo_city, `staffOnly`.

**This UI landed after P5c, so it is bound by the current design system, not the one in force when this spec was written.** `BrandsGrid.tsx` is on `admin/scripts/migrated-files.json`, so `npm run check:tokens` rejects raw `fontSize`, t-shirt or raw-px radii and off-scale spacing in it — and the new dialog must be added to that allowlist in the same commit that creates it. Concretely: `textStyle` and the role radii instead of `fontSize`/`borderRadius="2xl"`; semantic roles (`primary`, `muted`, `surfaceContainer`, `border`) instead of hand-picked ramp steps like `pasture.50` or `green.500`; icons from `react-icons/md`, never Lucide (`react-icons/lu`), per the P4.5 sweep; and a `Dialog.CloseTrigger` that wraps a real `CloseButton`, since a childless one renders an empty square. Dialog geometry comes from `theme/recipes.ts`'s dialog `base` — do not restate the positioner/content sizing by hand.

## Legal / LGPD

The existing shared Privacy Policy (`admin/src/features/legal/assets/PRIVACY_POLICY.*.md`, identical file also under `app/src/features/legal/assets/`) already discloses IP address, "approximate location derived from IP address (country, state, and when available, city)", OS, browser, and a forward-looking catch-all ("new technical data may be collected in the future to improve performance, security and user experience"). Most of this feature is already loosely covered by that catch-all; the concrete gaps are: `device_type`, client-side timezone, and explicit framing of this as a retained "login analytics" history rather than only security/session logs.

Per Samuel's direction during brainstorming, this spec includes a **full split** of both Privacy Policy and Terms of Use (all 3 languages: pt/en/es) into independent per-app documents:

- `admin/src/features/legal/assets/{PRIVACY_POLICY,TERMS_OF_USE}.{pt,en,es}.md` — rewritten to describe **Sator Admin only**, removing cross-references to the customer `app`.
- `app/src/features/legal/assets/{PRIVACY_POLICY,TERMS_OF_USE}.{pt,en,es}.md` — rewritten to describe **Sator (app) only**, removing cross-references to `admin`, and updated with the new login-analytics disclosure (device_type, timezone, retained history).
- Both apps' "Última atualização" / "Last updated" date at the top of each rewritten document must be bumped to the ship date.

Both `admin/src/features/legal/documents.ts` and `app/src/features/legal/documents.ts` export a `LEGAL_VERSION` constant whose own comment says: "Bump this whenever any PRIVACY_POLICY.*.md or TERMS_OF_USE.*.md changes materially. Users who already accepted an older version will be prompted again." This rewrite is exactly that case — **both apps' `LEGAL_VERSION` must be bumped** as part of this change, or every existing user silently keeps their old acceptance and never sees the new disclosure.

**This is a draft for legal review, not a certified legal document.** LGPD carries real compliance stakes for a business; this split and the new disclosure lines are written by an engineer, not a lawyer. This is the concrete instance of the "raise with whoever owns legal copy before implementing" flag recorded against item 1 in the now-deleted deferred-requests file (see Problem, above) — Samuel is acting as that reviewer here, not delegating it externally, which is his call to make, but it should still be flagged plainly rather than silently treated as settled.

## Testing

- `internal/loginanalytics`: unit tests for `ParseUserAgent` against a handful of representative UA strings (desktop Chrome, mobile Safari, mobile Chrome Android), and for `Recorder.RecordLogin` with a fake querier/geo-lookup verifying the insert happens and that a geo-lookup error doesn't propagate.
- `internal/geoip`: unit test for `Lookup` against a small fixture `.mmdb` (MaxMind publishes a test database for exactly this) covering a known IP → known city, plus the private/reserved-IP short-circuit.
- `internal/partner_brands/auth`: extend existing `service_test.go`/`handler_test.go` to assert `Login` still succeeds end-to-end when the analytics recorder errors (non-blocking requirement).
- Admin: `BrandsGrid.test.tsx` extended for the active-count badge rendering; new `BrandAnalyticsDialog.test.tsx` following the `PmsGrid.test.tsx` mocking pattern (mock the new API module, assert the table renders the aggregated breakdown).
- Admin, browser: the dialog is a dismissable layer with a table inside it, which is exactly the shape that has produced ten browser-only defects on this branch. It needs a Chromium pass at 390 and 1440, light and dark, before it is called done — jsdom green is not evidence for it.

## Review notes (2026-08-15)

Checked against the tree at `d7a4434`. Confirmed still true: `refresh_tokens`'
`subject_id`/`subject_type`/`expires_at` shape and the `RevokeRefreshToken` /
`RevokeAllRefreshTokensBySubject` doc comments quoted above; `ListPartnerBrands`
and `ListPartnerBrandsByPartnerID`'s exact `LEFT JOIN images` shape; the
`partner_brands/auth` `LoginRequest`, `Login(ctx, code, clientIP)` signature,
`NewPartnerAuthService(a, q, cfg)` constructor, and the handler's `clientIP`
computation; `internal/server`'s `s.logger`; and both apps' `LEGAL_VERSION` of
`"2026-07-23"`. Corrected: the source document has been deleted, and the admin
UI section predates the P5 token vocabulary and the Material icon sweep.
