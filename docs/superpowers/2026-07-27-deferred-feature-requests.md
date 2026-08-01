# Deferred feature requests — 2026-07-27

Raised same session as start of brand-standards plan execution. User chose
to park these and do brand-standards first. Not yet brainstormed/speced —
capture the raw asks + resolved answers so nothing is lost.

## 1. Login analytics (bundle: IP-geo + brand login counts)

- Collect user telemetry: geolocate by IP, city-level if possible.
  - Geo IP method: user said "you decide" — recommend self-hosted MaxMind
    GeoLite2 (no per-request third-party call, no external data sharing,
    just periodic DB file updates) over a third-party API (ipapi/ipinfo),
    which would ship user IPs off-platform per login.
  - **Legal flag (not yet addressed):** city-level IP geolocation is
    personal data under LGPD. `app/src/features/legal/assets/PRIVACY_POLICY.*.md`
    (en/es/pt) will need updated disclosure before this ships. Raise with
    whoever owns legal copy before implementing.
- "How many users a brand has logged in" — clarified: **currently active
  logged-in users per brand** (concurrent/active sessions), NOT distinct
  users who have ever logged in, and NOT a login-events-over-time series.
  Implies needing a live/active-session concept for `partner_brands/auth`
  (session table with expiry, not just a login-event log), plus admin UI
  to surface per-brand active count.

No spec written yet. Brainstorm both together next time — same event
source, same pipeline, into `internal/partner_brands/auth`.

## 2. Calculation comparison UI (app, mobile)

- Let a user compare two (or more — unconfirmed) SPV calculations side by
  side, in the customer `app`, with a layout that works on mobile screens.
- Independent of login analytics — pure frontend feature in
  `app/src/features/calculator`. Relevant existing files:
  `app/src/features/calculator/types/spvCalculator.ts` (`FormState`,
  `Result`, `AreaResult`), `SPVCalculator.tsx`, `useSpvCalculator.ts`.
- Not yet brainstormed: how many calcs stored/compared, where the
  comparison screen lives (new route vs. modal), whether it persists
  across sessions (would touch `app`'s offline IndexedDB, `DB_VERSION`
  bump — see drift warnings in `2026-07-26-brs-session-summary.md` for
  current version number before touching that store).

## 3. Small UX asks from Task 12 end-to-end QA (2026-07-31)

Raised by Samuel at the bottom of `.superpowers/sdd/2026-07-26-brand-standards/task-12-report.md`, out of scope for the brand-standards plan:

- Standards page cards (`admin/src/features/standards/components/StandardsPage.tsx`) need a visual affordance (e.g. chevron-right) showing they're clickable.
- Superuser crown icon in the header should be clickable/tappable on mobile.
- Navbar should cap at 5 items on mobile, with the profile icon moving into the header — applies to both `admin` and `app`.

Not yet brainstormed or speced.

## 4. Admin PmsGrid live-sync gap (found during Task 12 QA, not a request but worth tracking here)

`admin/src/features/standards/components/PmsGrid.tsx` has no `useEvents()`/`lastEvent` SSE subscription — it fetches PMS values once when its dialog opens and never refetches while open, unlike `StandardsSection.tsx` (list-level, which is live). Confirmed via dual-context browser test: editing a shared PMS value from one open grid does not appear in another already-open grid for the same shared standard until it's closed and reopened. Not a regression against any written brief in the brand-standards plan — flagged for triage/backlog, not blocking.

---

**Next time:** brainstorm #1 first (per user's stated priority order:
telemetry, then login count, then comparison), then #2, then #3/#4 as
smaller standalone fixes. Delete this file once all are absorbed into
their own specs or fixed.
