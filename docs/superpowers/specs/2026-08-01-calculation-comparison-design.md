# Calculation comparison + calculator form UX

Date: 2026-08-01

## Background

`app/`'s SPV calculator holds exactly one calculation at a time: `FormState`
and `Result` in `useSpvCalculator.ts`, each mirrored into `sessionStorage`
(keys `spv-calculator-form` / `spv-calculator-result`) so Android's
background-tab reclaim doesn't wipe in-progress work. Changing any field
nulls the result (`setResult(null)`), forcing a fresh Calculate.

Users want to compare several calculations — e.g. the same cultivar at
different seed prices or line spacings — which today means writing numbers
down and re-entering the form.

This spec also folds in three small, related calculator-UX asks raised in the
same conversation, since they all touch the same components.

## Goals

1. Let a user accumulate multiple calculations and view them side by side,
   on a dedicated tab, with a mobile-first layout.
2. Clear the calculator form after a *successful* PDF generation.
3. Select-all-on-focus for calculator inputs, so a value can be overwritten
   by typing rather than manually clearing first.
4. Put the profile item back in `app/`'s mobile bottom nav (it was moved to
   the header in an earlier UX pass; that change was right for `admin/`,
   which had 6 items to cap, but not for `app/`).

## Non-goals

- No persistence across tab close / app restart (see Persistence below).
- No cross-device or server-side storage of comparisons — this is entirely
  client-side, no API change.
- No comparison of calculations from different sessions/brands.

## Design

### Comparison entries

An entry snapshots everything needed to display a comparison row without
recomputing: the `FormState` that produced it, the resulting `Result`, the
cultivar name, and the resolved standard's display name (looked up at add
time — the standards list can change under the user via SSE, and a
comparison should show what was actually used).

Entries carry a client-generated id (`crypto.randomUUID()`) so removal
targets one entry rather than an index that shifts.

### Persistence

`sessionStorage`, a third key alongside the two the calculator already uses
(`spv-calculator-comparisons`), read/written through the same
`readFromStorage` helper pattern in `useSpvCalculator.ts`. Same durability
tier as the form and result it's derived from: survives Android's
backgrounding reload, cleared when the tab actually closes.

Deliberately *not* IndexedDB: comparisons are ephemeral working state, not
cached server data. Using IndexedDB would mean a `DB_VERSION` bump and a new
object store (the app's offline cache tier is for cultivars/standards/BRS
data synced from the API), which is a heavier and unrelated concern.

### Adding to the comparison

An "Add to comparison" button appears alongside the result, enabled only
when a result exists (same condition that already gates the existing
result panel).

On add: snapshot the entry, append to the list, and null the current
`result` — which is exactly what editing any field already does. **The form
itself is not cleared.** Comparisons are overwhelmingly "same cultivar, one
input changed" what-ifs, so keeping the values lets a user tweak one field
and add again; clearing would force full re-entry every time and fight the
feature's main use case. Nulling the result means the user must Calculate
again before adding, which also prevents accidentally adding the same
calculation twice.

A separate "Clear form" button covers the deliberate full-reset case,
placed near the form's actions (not near the comparison list, so it can't
be mistaken for "clear comparisons").

### Comparison tab

New route `/comparison` with its own nav entry, bringing `app/`'s nav to 4
items: calculator, cultivars, comparison, profile. That is within the
5-item mobile cap established in the earlier nav pass, so all four render
in the bottom nav on mobile.

`app/src/constants/navigation.ts` gains the comparison item and keeps
`/profile`; `MobileNav.tsx` drops its `MOBILE_NAV_ITEMS` filter that
currently excludes `/profile`; `Header.tsx`'s `ProfileLink` (mobile-only)
is removed. `admin/` is untouched — its header profile link and 5-item cap
stay as-is.

The page renders one card per entry, stacked vertically (Chakra `Stack`),
each showing the cultivar, the standard used, the distinguishing inputs,
and the computed results, with a remove control. Stacked cards over a
side-by-side table: on a phone a metric-per-row / calc-per-column table
requires horizontal scrolling to read a single calculation, whereas a card
is self-contained and scannable at any width. On wide viewports the cards
lay out in a responsive grid so several are visible at once, mirroring how
the calculator already switches to a two-column layout at `lg`.

Empty state: a short message pointing back at the calculator, in the same
style as other empty states in the app.

### Clear form on successful PDF generation

In `GeneratePDFDialog.tsx`, after generation succeeds (and only then — not
on any of the existing error paths: `unconfigured`, `logo-failed`,
`session-expired`, or a `null` return from `buildPdfDocument`), reset the
form and result to their empty state, clearing the corresponding
`sessionStorage` keys. A generated PDF is a finished transaction, unlike
adding to a comparison, which is a mid-flow step.

Comparison entries are **not** cleared by this — they're a separate,
explicitly-curated list.

### Select-all on focus

Calculator inputs select their entire current value when focused, so typing
replaces it. Applies to the numeric text inputs the user actually edits
repeatedly — `NumericField.tsx` (and `NumericFields.tsx`), plus the
custom-PMS input, which is a `NumericField` already. Read-only inputs (the
known-PMS display) and selects are unaffected.

Implementation is an `onFocus={(e) => e.target.select()}` on the shared
`NumericField` component, so it applies once at the shared layer rather
than per usage site.

## Error handling / edge cases

- A cultivar or standard deleted (via SSE) after an entry was added: the
  entry keeps rendering its snapshotted names and values. It is a record of
  a past calculation, not a live view — no re-resolution, no stale-data
  cleanup.
- `sessionStorage` write failure (quota, private-mode restrictions): same
  `try`/`catch` + `console.warn` treatment `useSpvCalculator.ts` already
  applies to the form and result writes. The in-memory list keeps working;
  only cross-reload durability is lost.
- Malformed/legacy JSON under the comparisons key: `readFromStorage`
  already falls back to the default on a parse failure.

## Testing

- `useSpvCalculator` (or a small extracted comparison hook): add, remove,
  clear-form, and sessionStorage round-trip, including the "add nulls the
  result but preserves the form" behavior.
- Comparison page component: empty state, renders one card per entry,
  remove removes the right entry.
- `GeneratePDFDialog.test.tsx`: extend to assert the form is cleared on
  success and *not* cleared on each existing failure path.
- `NumericField`: focus selects the current value.
- Nav: `app/`'s mobile nav renders all 4 items including profile, and the
  header no longer renders a profile link.
