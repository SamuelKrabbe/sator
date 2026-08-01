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

## 3. Small UX asks from Task 12 end-to-end QA (2026-07-31) — done 2026-08-01

Raised by Samuel at the bottom of `.superpowers/sdd/2026-07-26-brand-standards/task-12-report.md`, out of scope for the brand-standards plan. Fixed directly (no brainstorming needed, small independent punch list):

- Standards page cards (`admin/src/features/standards/components/StandardsPage.tsx`) now show a chevron-right affordance.
- Superuser crown icon in admin's header is now a `ToggleTip` (tap-to-open), matching the codebase's existing tap-friendly tooltip pattern, instead of a hover-only `Tooltip`.
- Both `admin` and `app`'s mobile bottom nav no longer render a profile item; a profile link/avatar was added to both `Header.tsx` components (mobile-only via responsive `display`), capping admin's mobile nav at 5 items.

## 4. Admin PmsGrid live-sync gap — done 2026-08-01

`admin/src/features/standards/components/PmsGrid.tsx` now subscribes to `useEvents()`/`lastEvent` and refetches while open on any `brand_standards` event, matching `StandardsSection.tsx`'s pattern. Regression tests added in `PmsGrid.test.tsx`.

---

**Next time:** brainstorm #1 first (per user's stated priority order:
telemetry, then login count), then #2. Delete this file once both are
absorbed into their own specs.
