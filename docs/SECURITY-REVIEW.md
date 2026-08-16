# Security review — 2026-08-16

A review of Sator's authentication and authorization boundary: a static read of
`api/`'s auth code, active probing of a local stack, and non-destructive probing
of the authorized development hosts. It records what was tested, what was found,
what was fixed in this pass, and what is left with a recommendation.

## Scope and authorization

- **Local:** the full stack via `./run`, probed with a scripted set of requests.
- **Remote, authorized by the owner:** `dev.calculadoraspv.com.br` (app),
  `dev.admin.calculadoraspv.com.br` (admin) and their API
  `dev.api.calculadoraspv.com.br`. Development environments only. Probing was
  **non-destructive**: no write attempts, and no rate-limit flooding against the
  shared dev box.
- Production hosts were **out of scope** and were not touched.

## What held up

Both statically and against the live dev API, these behaved correctly:

- **Anonymous access.** Every protected route returns 401 without a session.
- **Token forgery.** An `alg=none` token claiming `is_superuser` is rejected;
  the keyfunc accepts only HMAC. Garbage tokens are rejected.
- **The subject-type boundary.** A staff session cannot reach brand-only routes
  and vice versa. Because both auth systems share one JWT secret, this is the
  most important control in the system, and it holds. (Note: a staff session on
  a brand-only route returns 401, not 403 — the brand middleware reads only the
  brand cookie, which staff never have. This is the documented design, not a
  gap.)
- **CSRF.** State-changing requests from a disallowed `Origin`, or with no
  `Origin`, are rejected with 403 — including on the login routes themselves.
- **CORS.** The API reflects `Access-Control-Allow-Origin` only for allowlisted
  origins; an attacker origin gets no ACAO header.
- **User enumeration.** `forgot-password` returns 202 for both registered and
  unregistered addresses; the timing is equalized by doing the work in a
  background goroutine.
- **Login brute force.** Both staff and brand logins rate-limit per IP (six
  attempts trips it), and brand login has a global backstop because a four-digit
  code space is otherwise trivially brute-forceable.
- **SQL injection.** No query is built by string concatenation; everything goes
  through `sqlc`-generated parameterized queries.
- **XSS.** Markdown rendering uses no raw-HTML pass-through and there is no
  `dangerouslySetInnerHTML` on user data.
- **Error masking.** 5xx responses are replaced with a generic message and no
  machine-readable code; malformed input is rejected before it reaches a parser.
- **Transport.** HSTS, `X-Content-Type-Options`, `Referrer-Policy` and a
  `frame-ancestors` CSP are present on both frontends. `TRACE` is refused (405).

## Findings

### F-1 — Unbounded JSON request body — **fixed**

**Severity:** medium. `helpers.ParseJSON` decoded a request body with no size
limit, where the multipart helper already caps uploads at 10 MB. An
unauthenticated 286 MB body to `/auth/login` was fully read and decoded before
credentials were checked — a memory-pressure denial-of-service vector on a
memory-limited container.

**Fix:** `ParseJSON` now wraps the body in `http.MaxBytesReader` at a 1 MB cap
(`MaxJSONBodyBytes`), far above the largest legitimate body (a 200-id batch
presign is ~8 KB). An oversized body now errors during decode and returns 400.
Covered by `TestParseJSON_RejectsOversizedBody`.

### F-2 — Missing frame and feature-policy headers — **fixed**

**Severity:** low. The frontends set `Content-Security-Policy: frame-ancestors
'none'` but no `X-Frame-Options` and no `Permissions-Policy`.

**Fix:** both `vercel.json` files now add `X-Frame-Options: DENY` (a belt to the
`frame-ancestors` suspenders for older engines) and a `Permissions-Policy` that
denies camera, microphone, geolocation and FLoC — none of which either SPA uses.
HSTS gained `includeSubDomains`. These take effect on the next Vercel deploy.

### F-3 — Image presign has no ownership check — **fixed**

**Severity:** low. `ImageService.PresignDownloadURL` resolved an image by id and
signed a URL for it with no check that the requesting subject was allowed to see
the owning entity. Any authenticated subject — including a brand session — could
presign any image whose UUID it knew.

**Fix:** the presign now takes an `image.Viewer` (subject type and id, built from
the request's claims) and authorizes before signing. Staff are unscoped, because
`admin/` legitimately renders every partner, brand and user asset. A brand
session is scoped by `IsImageVisibleToBrand` to exactly what `app/` resolves: its
own brand logo, its partner's logo, and the logos of the BRS brand its watermark
resolves to — itself when licensed, otherwise the default BRS brand, which sits
under another partner. Anything else is `ErrImageNotFound` (404, not 403: a
distinct forbidden would confirm the id exists). The batch endpoint keeps
dropping what it cannot resolve rather than failing the whole request, so an
admin grid never breaks on one bad id.

**Covered by:** `internal/image/authz_test.go` (unit, fake querier: brand denied,
brand allowed, staff never queried, batch omits) and, against real Postgres,
`TestSecurity_BrandPresignIsScopedToWhatItMaySee` and
`TestSecurity_StaffPresignIsNotScoped` in `internal/server/integration_test.go`.
The brand test asserts a brand session cannot presign a staff avatar and cannot
presign an unrelated brand's logo, while all four watermark assets still resolve.

**Trap the integration test hit:** uploads deduplicate by hash, so fixture PNGs
of identical dimensions give several entities *one* image row and a scoping test
passes against itself. Every asset in those tests has its own dimensions.

### F-4 — Brand-login global backstop is also a global lockout — **fixed**

**Severity:** low / by-design tradeoff. The global brand-login limiter (50
attempts per 15 minutes across all codes) is what defends the ten-thousand-code
space against a rotating-IP attacker, but it was charged by *every* attempt, so
ordinary traffic walked toward it and one attacker could lock every brand out of
the customer app cheaply.

**Fix:** the global bucket is now charged **once per exhausted IP**, not per
attempt. `RateLimiter.AllowReportingExhaustion` reports the first refusal for a
key, and only that refusal charges the backstop; `RateLimiter.Exhausted` gates
login on the backstop without charging it. Reaching the lockout now takes 50
distinct IPs each burning their whole five-attempt budget inside the window —
about 300 failed attempts — while a user mistyping a code never moves the bucket
at all. Covered by `TestLogin_OrdinaryFailuresNeverChargeTheGlobalBackstop` and
`TestLogin_GlobalBackstopTripsAfterFiftyExhaustedIPs`, plus the two new
`RateLimiter` unit tests.

**Single-replica assumption, unchanged and now load-bearing.** The limiters are
in-memory per process: a restart clears them, and with more than one replica each
gets its own budget, so both the per-IP guarantee and the backstop weaken by a
factor of the replica count. Sator runs one API replica today. Before scaling
past one, move both limiters to shared state (Redis, or a Postgres table keyed by
IP with a window column) — the interface to reimplement is `Allow`,
`AllowReportingExhaustion`, `Exhausted` and `Reset` in `internal/auth/ratelimit.go`,
and nothing else touches the counters.

### F-5 — Full CSP not enforced — **recommendation**

**Severity:** low. The CSP restricts framing but sets no `script-src` /
`default-src`, so it does not mitigate injected-script execution. **Still not
enforced:** the draft below was written against what the source actually loads,
but it was *not* run against a real `npm run build` of either app, so it must not
be pasted into `vercel.json` yet. An over-tight CSP white-screens the SPA on the
next deploy, and neither app has a staging gate between a merge and a live site.

**Draft policy**, one line per directive, identical in both apps except where
noted:

```
default-src 'self';
script-src 'self' 'sha256-<hash of the boot script in dist/index.html>';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
font-src 'self' data:;
connect-src 'self' https://api.calculadoraspv.com.br https://dev.api.calculadoraspv.com.br https://<account>.r2.cloudflarestorage.com;
worker-src 'self';
manifest-src 'self';
base-uri 'none';
object-src 'none';
form-action 'self';
frame-ancestors 'none'
```

What each awkward part is forced by, and what still has to be settled:

- **The inline boot script is the whole problem.** Each `index.html` runs an
  inline `<script>` that reads next-themes' storage key and sets `data-boot`
  before React mounts — deleting it reintroduces the white flash on a cold dark
  start. So `script-src` needs either its `sha256-` hash or `'unsafe-inline'`,
  and `'unsafe-inline'` would make the directive decorative. **The hash is of the
  built file, and it changes whenever that script changes**, so pinning it in
  `vercel.json` couples the two: whoever edits the boot script must recompute
  `openssl dgst -sha256 -binary <script> | openssl base64 -A`. Say so in a
  comment next to it, or the next edit ships a blank page.
- **`style-src` keeps `'unsafe-inline'`.** Both `index.html`s carry an inline
  boot `<style>` (which must stay inside `@layer boot`, per `CLAUDE.md`), and
  Emotion injects Chakra's styles at runtime. Whether Emotion's production
  insert path trips `style-src` is exactly the thing a real build has to answer;
  assume it does until measured.
- **`img-src` needs `blob:` and `data:`** for `CultivarDetails.tsx`'s share-image
  canvas and the PDF viewer, and a wildcard `https:` for presigned object URLs —
  images come back on a storage host, not the API origin.
- **`connect-src` needs the storage host too**, not just the API: `lib/pdf/
  chrome.ts` `fetch()`es logo bytes from a presigned URL. Fill in the real R2
  account host from `STORAGE_ENDPOINT`; a MinIO deployment has a different one.
- **`app/` additionally loads Vercel Analytics and Speed Insights**
  (`@vercel/analytics`, `@vercel/speed-insights` in `main.tsx`), which fetch a
  script from and beacon to Vercel's own hosts. Either add those hosts to
  `script-src`/`connect-src` or the panels go quiet. `admin/` has neither.
- **Both apps register a service worker**, hence `worker-src`; both ship a
  webmanifest, hence `manifest-src`.

**The verification that is owed, and the order it goes in:** `npm run build` in
each app, serve `dist/` behind a static server that sets the header (Vercel's own
`vercel dev` or any small server — the header is what matters, not the tool),
then drive both apps in Chromium through the `playwright-chromium` skill with the
console captured, exercising the surfaces most likely to violate: sign-in, the
calculator, a PDF generate → preview, the cultivar share image, and in `admin/` a
logo grid and one dialog. Zero `Content-Security-Policy` console entries is the
gate. Only then does it go into both `vercel.json`. Shipping it unverified is
worse than the finding it fixes.

## Remote verification summary (dev hosts)

All non-destructive probes against the live dev API returned the safe result:
protected routes 401, forged tokens 401, no CORS reflection to a foreign origin,
CSRF 403 on foreign-origin state changes and on login, enumeration-safe reset,
`TRACE` 405, errors masked. The live dev deployment matches the local behaviour.
Authenticated and presign-IDOR checks were not run remotely — that needs dev
credentials, which were not assumed.

## Changes landed in this pass

- `api/internal/helpers/json.go` — JSON body size cap (F-1), with a test.
- `app/vercel.json`, `admin/vercel.json` — frame/feature/HSTS headers (F-2).
- `api/internal/image/authz.go` and `internal/db/queries/images.sql` — presign
  scoped to what the session may see (F-3), with unit and integration tests.

Open items F-4 and F-5 are recorded above and in `docs/STATUS.md`.
