# P5 — Component sweep and screen migration — Design

Approved 2026-08-09. Assumes no prior conversation context.

Read first: `2026-08-03-visual-direction-design.md`. That document is P5's
brief and this one does not restate it. Where the two disagree, this one wins,
and every place they disagree is called out below.

---

## 1. What P5 is, and what it is not

The tokens already exist. P2 and P2.5 shipped Inter Variable self-hosted, the
seven Sator type roles, the `control`/`surface` radii, the semantic colour
roles, `springs.ts` and `recipes.ts`. What did not happen is adoption. Measured
across both apps on 2026-08-09:

| | On the new thing | Still on the old thing |
|---|---|---|
| Radii | 19 `control` / `surface` | 108 `2xl` / `md` / `lg` / `xl` / `sm`, plus 5 raw px values |
| Type | 46 `textStyle` | 194 raw `fontSize`, including `40px`, `28px`, `11px` |
| Primitives | `SearchBar` and `ErrorState`, both in `admin/` only | no `EmptyState`, `FormField`, `MetricRow` in either app; `LoadingSpinner` where the brief wants skeletons |

Of the seven type roles, four have consumers (`body`, `bodySm`, `label`,
`cardTitle`). `pageTitle`, `sectionTitle` and `metric` have **zero** — and
`metric` is the role the brief calls the one doing product work.

So P5 is not a fresh visual-direction debate — that was settled 2026-08-03 —
and it is not a token-building phase. **P5 is the phase where the codebase
starts speaking the vocabulary P2.5 defined**, plus the five primitives that
were specified and never built.

Two approaches were considered and rejected, recorded so they are not
re-proposed:

- **Mechanical token sweep first.** Replace all 108 radii and 194 `fontSize`
  call sites with no composition change, then build primitives. Cheap and
  reviewable, but touches every file twice and produces uniformity without
  judgment — the exact "consistent but not considered" failure the program
  spec warned about.
- **Screens only, extract a primitive on the third repeat.** Least new code.
  Rejected because the third repeat already happened: ten files improvise
  empty/error text today, and each screen would re-solve it differently.

---

## 2. Shape and sequencing

Three sub-phases, one spec (this document), plans authored separately.

### P5a — foundations

1. **One cleanup task**, before any primitive. Items assigned to P5 by earlier
   phases, listed in §6.
2. **Five primitives**: `EmptyState`, `ErrorState`, `LoadingState` and
   `FormField` in **both** apps, duplicated rather than shared, per the repo's
   no-shared-package rule. `MetricRow` is **`app/` only** — `admin/` has no
   calculator and no metric surface, and a copy with no consumer is the
   dead-token problem P5 exists to fix.
3. **Per-app density recipes**, selected once at the recipe level rather than
   per call site:

| | `app/` | `admin/` |
|---|---|---|
| Control height | 48px | 36px |
| List / table row | 56px | 40px |
| Screen gutter | 16px | 24px |
| Touch target floor | 44px (`sizes.touch`) | 32px |
| Icon default | `icon.md` (1.5rem) | `icon.sm` (1.25rem) |

### P5b — `app/` screens

One screen at a time, in the order in §4. Includes the two named deliverables
that live in `app/`: skeletons replacing spinners (§5.2 of the brief) and the
answer moment (§5.3).

### P5c — `admin/` screens

Same loop. **Its plan is authored after P5b lands**, using what P5b learns.
Specced here so the rules are written once and the two apps cannot drift into
two design systems.

---

## 3. Primitive anatomy

All live in `src/components/common/`, exported from the barrel. None are
`lazy()`-loaded, so the barrel re-export rule in `CLAUDE.md` does not apply.

### The state trio

`EmptyState`, `ErrorState` and `LoadingState` share one anatomy, fixed by §5.4
of the brief:

- One **Material** icon at 32px in `muted`. (The brief says "one Lucide icon";
  it was written before P4.5 replaced Lucide with `react-icons/md`. Material.)
- Title in `cardTitle`.
- One line of `bodySm` in `muted` saying **what to do next**, not what went
  wrong.
- At most one action, and only when a real action exists.
- No illustration, no card border, no shadow. Centred in the region it
  replaces, never in the viewport.

`ErrorState` branches on the API error's machine-readable `code`, never on
message text — the standing repo rule. `admin/`'s existing `ErrorState` is
rewritten to this anatomy rather than a second one appearing beside it.

`LoadingState` is skeleton-based and takes the geometry it imitates: row
height, row count, column widths. A skeleton that does not match the layout it
replaces is a differently-shaped spinner. It never pulses faster than 1.5s and
is suppressed under `prefers-reduced-motion`.

**`admin/` has no `MotionConfig`.** P3 wired `reducedMotion="user"` in
`app/src/main.tsx` only. P5a adds it to `admin/src/main.tsx` before
`LoadingState` ships, or the reduced-motion guarantee is false in one app.

`Spinner` survives in exactly two places: the in-place busy state of a control
the user just activated, and full-app boot before any layout is known.

### `FormField`

Wraps label + control + help + error so dialogs stop repeating that block. It
owns the `aria-describedby` and `aria-invalid` wiring, which is currently
hand-done and inconsistent. It does **not** wrap the control itself —
`FormSelect`, `AppSelect` and Chakra's `Input` remain the control; `FormField`
is the surround.

### `MetricRow`

A `label` key against a `metric` value in tabular figures, with an optional
emphasis flag. Built in P5 ahead of its main consumer because P6's comparison
screen is specified against it — building it now means P6 composes instead of
inventing.

### Tests

Unit tests per primitive for the states it can be in, plus an accessibility
test on `FormField` asserting the label/error association. That is a real
regression risk and jsdom can genuinely catch it, unlike the layout work.

---

## 4. P5b — screen order and definition of done

Order is cheapest first, riskiest last, so the density recipes are proven
before they reach the screen that decides the app's first impression.

1. **`/legal/:document`** — `LegalPage` + `MarkdownViewer`. Type-heavy, no
   data, no interaction. The type scale either works here or nowhere.
2. **`/sign-in`** — a small, self-contained screen. **Not a `FormField`
   consumer**: `app/`'s sign-in is a `PinInput` brand-code entry inside a
   single `Field.Root`, not a label/help/error form. This screen proves the
   density recipe and the restraint rules on a full-screen surface, nothing
   more.
3. **`/cultivars`** — `CultivarList`: skeleton on cold load, `EmptyState`
   twice with distinct copy (no cultivars vs no search results). Plus
   `CultivarDetails` — **328 lines, not the 528 the program spec records**;
   it shrank since. Still the largest component in `app/`.
4. **`/comparison`** — `EmptyState`. P6 rebuilds this screen, so P5 makes it
   correct, not clever.
5. **`/`** — the calculator: `SPVCalculator` + `SPVResult`, the nine
   signed-off removals in §4.1 of the brief, and the answer moment. Note the
   brief's `setTimeout(350)` **is already gone**; what remains is a bare
   `scrollIntoView({ behavior: 'smooth' })` at `SPVCalculator.tsx:126`, so the
   work is making the scroll start *with* the entrance spring rather than
   deleting a timer. Verify §4.1's other line numbers by grep before trusting
   them — several in that table have drifted.
6. **The overlays** — `FeedbackDialog`, `GeneratePDFDialog` and
   `PdfPreviewDialog`, plus `AccountPanel`, `Header` and `Footer`. They carry
   raw `fontSize` and Chakra radii like every other file and §8 does not
   exempt them. `AccountPanel` was rebuilt in P4, so it needs token migration
   only, not recomposition. `FeedbackDialog` is `app/`'s **one real
   `FormField` consumer** — the primitive gets its actual workout in P5c,
   where `admin/`'s ten dialogs live.

   `GeneratePDFDialog` → `PdfPreviewDialog` is the one place in `app/` where a
   dismissable layer opens in the same tick another closes — the shape that
   produced the Suporte defect in P4, never confirmed in a browser. This is
   where that check finally happens.

### Definition of done, per screen

All of it, or the screen is not done:

- Composes on the primitives; no local empty/error/loading improvisation left.
- Every radius in the file is `control`, `surface` or `full`. Every type is one
  of the seven roles, at most four roles per screen. Every spacing value comes
  from `1 · 2 · 3 · 4 · 6 · 8 · 12`, or from the semantic layout tokens
  (`gutter`, `stack`, `section`).
- The six restraint rules applied — including rule 4's ruling that a secondary
  action is **always rendered and `disabled`**, never conditionally mounted.
- A layout-matching skeleton if the screen fetches.
- Tests updated, suite green, `tsc -b --noEmit` and lint clean.
- A Chromium screenshot at 390 and 1440, light and dark, approved by Samuel
  **before the next screen starts**.

Rejecting a screen revises that screen only; nothing downstream has been built
on it yet.

### Decided per screen, recorded when decided

- **Which value is the calculator's single `metric` headline.** It depends on
  plantation method; §5.3 fixes only that there must be exactly one.
- **Whether `CultivarDetails` is split.** Judged from inside the file. A split
  that does not reduce anything is churn.

### Amendment, recorded 2026-08-09 when P5b landed

- §4's original six units could not satisfy §8. `AcceptTerms` became its own
  unit, and `PartnerBanner` plus the nav/shell files folded into the overlays
  unit.
- **§4's "`EmptyState` twice with distinct copy (no cultivars vs no search
  results)" was wrong** — `app/` has no cultivar search, so that screen has one
  `EmptyState`. Adding a search is product scope, not P5b.
- `CultivarDetails` is ~430 lines, not the 328 §4 records.
- The `indicator` / `indicatorLarge` radii were added to both apps' `tokens.ts`
  so M3's nav-indicator shapes survive the "no raw px" rule; `sheet` (28px,
  M3's bottom-sheet corner) and the `logoPlate` colour role followed for the
  same reason in the overlays unit.
- A modal overlay counts as its own four-role surface, separate from its host
  screen (recorded against Task 6 in the P5b plan).

---

## 5. Testing, guards and the limits of green

P5 is the phase where a green suite means least. Spacing, weight, contrast and
motion are invisible to jsdom. The suite's job here is narrow and stated as
such: it guards **behaviour** — the primitives' states, `FormField`'s
label/error wiring, that a skeleton renders while loading and the real content
after — and **nothing about appearance**. Appearance is guarded by the
per-screen Chromium pass, which is a gate, not a formality.

One mechanical guard, because a rule nobody enforces decays: a check that fails
on a Chakra radius key or a raw `fontSize` **in a migrated file**. This only
works as a per-file allowlist that shrinks as P5b and P5c proceed; a repo-wide
version fails on day one against 108 call sites. If the allowlist turns out
fiddly in practice, say so and drop it rather than ship a guard that gets
disabled.

(The program spec's other suggested guard — extending `design-tokens-ci.yml` to
`diff` `theme.test.ts` — **is already done**, at `design-tokens-ci.yml:41`.)

**Chakra version skew — resolved 2026-08-09, before P5a started.** `app/`
declared `^3.31.0` and `admin/` `^3.33.0`; the caret meant each app resolved
whatever was current at its own last install, and CI runs `npm ci`, so the guard
comparing byte-identical token files structurally could not see two apps
building against different Chakra versions. Both now pin `3.36.1` exactly, no
caret. P5a widens the surface by adding recipe-level density values, so this had
to land first rather than before P5c as originally scheduled.

Two tests needed rewriting for the bump, neither a behaviour change:
`theme.test.ts` asserted which branch Chakra's conditional-token flattening
happens to keep (3.33 kept `_dark`, 3.36 keeps `_light`) — an internal, not a
fact about this theme; and `AccountSurface.test.tsx`'s Suporte guard asserted an
intermediate state that 3.36 no longer exposes under jsdom, rewritten to assert
the invariant that matters instead. Verified in Chromium against the full stack.

---

## 6. The cleanup task (P5a, task 1)

Assigned to P5 by earlier phases. **Every item below was re-checked against the
tree on 2026-08-09**, because the program spec's list had gone stale in both
directions — some items were already fixed, and one was described as inert when
it is not.

Real work:

- `ColorModeButton` defined but never rendered, in either app. Confirmed: no
  consumer outside its own file. Delete it.
- `app/src/components/common/ScrollToTopButton.tsx` — confirmed zero consumers
  beyond the barrel export. Delete it. (If it is ever revived instead: its
  `zIndex={1000}` now sits *below* `MobileNav`'s `zIndex="sticky"` (1100), and
  its `bottom: calc(1.5rem + inset)` puts it inside the bar's band, so it would
  render behind the bar.)
- `app/`'s `AccountPanel` `handleCopyCode` — **one defect, not the two the
  program spec lists.** `navigator.clipboard.writeText(brand.code)` is
  unawaited, the success toast fires unconditionally on the line after it, and
  the `setTimeout(… , 2000)` resetting `copied` has no unmount cleanup. Await
  the write, toast on resolution, clear the timer on unmount.
- `admin/`'s circular import `components/layout` → `AccountSurface` →
  `features/auth` → `ProfilePage` → `components/layout`, which resolves today
  only because every binding in the loop is a hoisted `export function`.
- `admin/src/components/layout/Sidebar.tsx` — **two** stray `<>…</>` wrappers
  (around lines 63 and 183), not one.
- `admin/src/main.tsx` has no `MotionConfig reducedMotion="user"`; `app/` does.
  Add it (see §3).
- Recipes still carry legacy radii: `borderRadius: "xl"`, `"md"` ×2 and
  `"2xl"` in `app/src/theme/recipes.ts` and the same shape in `admin/`. The
  recipe layer must be migrated to `control`/`surface` before screens are
  judged against a rule the recipes themselves break.
- Nested `100vh` **inside the shell** — the real list, by grep:
  `app/.../CultivarList.tsx:38`, `admin/.../ProfilePage.tsx:293`,
  `admin/.../CultivarsTable.tsx:124`, plus the remaining `admin/` grids.
  `admin/src/App.tsx`'s `h="100vh"` no longer exists. **Do not touch the
  full-screen pages** — `SignIn`, `SignUp`, `AcceptTerms`, `AcceptInvitePage`,
  `ForgotPasswordPage`, `ResetPasswordPage` and both `LoadingSpinner`s render
  outside the shell, where `100vh` is correct. The program spec's flat list did
  not make that distinction and following it literally would break them.
- `MdStraighten` at `admin/`'s sidebar 18px reads like a battery. One look
  during the sweep; a size change is preferred to a third glyph.

Already resolved, recorded so nobody re-does them:

- ~~`app/.../ProfilePage.tsx`'s inert `flex="1"`~~ — the file does not exist;
  `app/` deleted `/profile` outright in P4.
- ~~Light `muted` fails AA on tonal surfaces~~ — the move to `gray.600` already
  landed. Re-measured today against the shipped ramp: light `muted` on
  `lowest / low / DEFAULT / high / highest` = **7.67 / 7.33 / 6.99 / 6.09 /
  5.21**; dark `muted` (`gray.300`) = **14.26 / 11.97 / 10.08 / 7.02 / 5.21**.
  Every level clears AA in both modes. **But the premise underneath it was
  wrong:** the program spec called this inert "because nothing renders on the
  tonal levels yet", and 14 files now use `surfaceContainer`, `.high` ×11 and
  `.highest` ×4. It was live, not inert; it just happens to pass.
- ~~Role-named shadows have no consumers~~ — `recipes.ts` already uses
  `drawer`, `dialog` and `popover`. No numeric `boxShadow: "md"` remains.
- ~~`design-tokens-ci.yml` does not guard `theme.test.ts`~~ — it does, at
  line 41.

Standing rule, not a task: dark `outline` (`gray.400`) measures **3.01:1** on
`surfaceContainer.highest`. It is a 3:1 non-text role so it passes, by
0.01. **No dark surface lighter than `gray.600`.**

---

## 7. Out of scope

Stated so none of it reads as forgotten:

- **`DataTable`.** `admin/`'s grids keep their current markup. Revisit only if
  P5c finds the same table logic a fourth time.
- **`Sheet`.** Dialogs stay dialogs on mobile. This drops the highest-risk item
  in the brief: 13 `Dialog.Root` call sites converting to bottom sheets is
  precisely the dismissable-layer/focus/z-index shape that has produced four
  browser-only defects on this branch.
- **The comparison screen's product redesign.** P6 owns it.
- **Chakra version alignment.** Done ahead of P5a, not part of it — see §5.
- **`Sator*` component prefixes.** Settled in the brief's §6: unprefixed,
  role-named. Do not relitigate.

---

## 8. Acceptance for P5 as a whole

- No screen, dialog or shell component in `app/` renders a raw `fontSize` or a
  Chakra radius key — including `theme/recipes.ts` itself.
- Every list or grid screen in `app/` shows a layout-matching skeleton on cold
  load, verified in a browser, not only in tests.
- Pressing Calcular on a phone-sized viewport produces one continuous motion —
  the result's entrance and the scroll are the same gesture, not a scroll
  followed by a paint. Verified in a browser.
- Every empty and error state in `app/` is an `EmptyState` or `ErrorState`.
- Both apps' suites, `tsc` and lint are green, and both build.
- P5c has a written plan and a stated Chakra-alignment decision.

---

## 9. P5c — units, mapping and decisions

Written 2026-08-14, after P5b landed, as §2 requires. Every count below is from
the tree on that date: 168 raw `fontSize` across 34 non-test files, 119 legacy
radii, 23 `textStyle`, no token guard. A larger surface than `app/` was.

### 9.1 Units, cheapest first

Nine, plus a foundations unit that touches no screen. One commit and one
Chromium gate each, exactly P5b's loop.

**Unit 0 — foundations.** `logoPlate` → `brandPlate` and `onLogoPlate` →
`onBrandPlate` in both apps' `semantic.ts`, moving together because the file is
byte-identical guarded. No test pins either name and `app/`'s `Footer` is the
only consumer, so the rename is free. The role's shape — `transparent` light,
`gray.200` dark — already is what uploaded brand art needs: a plate only where
the surface would otherwise swallow it. `admin/`'s copy has had zero consumers
since it was added; this unit gives it four.

Also here: the t-shirt `fontSize` values still in `recipes.ts` in **both** apps
(§8 names that file, so it is P5's debt, not P5c's), and the token guard ported
to `admin/` as `admin/scripts/check-migrated-tokens.mjs` with an initially empty
`migrated-files.json`, a `check:tokens` script and a step in `admin-ci.yml`,
mirroring `app-ci.yml:36`.

`components/common/WorkInProgress.tsx` is **deleted**, not migrated: 6.2KB of UI
whose only reference is the barrel export. Same disposition as
`ScrollToTopButton` in P5a.

Unit 0 has no screen of its own but changes `app/`'s dialogs through
`recipes.ts`, so its browser check rides with Unit 1's gate and covers both apps.

| # | Unit | Files |
|---|---|---|
| 1 | legal | `LegalPage`, `MarkdownViewer` |
| 2 | out-of-shell pages | `SignIn`, `SignUp`, `AcceptInvitePage`, `ForgotPasswordPage`, `ResetPasswordPage`, `AcceptTerms` |
| 3 | shared controls | `SearchBar`, `TablePagination`, `AppSelect` |
| 4 | users | `UsersTable`, `UserDialog` |
| 5 | cultivars | `CultivarsTable`, `CultivarDialog`, the four `CultivarDetailsDrawer` files |
| 6 | standards | `StandardsPage`, `StandardsSection`, `PmsGrid`, `StandardDialog`, `RenameStandardDialog` |
| 7 | partners | `PartnersGrid`, `BrandsGrid`, `PartnerDialog`, `PartnerBrandFormDialog` |
| 8 | account | `ProfilePage`, `DeleteAccountDialog`, `StepDownDialog`, `RemoveAvatarDialog` |
| 9 | shell | `Header`, `Sidebar`, `MobileNav`, `AccountSurface`, `HeaderActionOverlay`, `NavigationIndicator`, `PageHeaderContext` |

`AcceptTerms` is in unit 2, not with legal: `App.tsx:56` mounts it as a gate
outside the shell, alongside the auth pages, not as a route under it. Unit 7
covers two routes, `/partners` and `/brands`. Unit 3 precedes every grid because
all four consume its controls. `components/ui/`'s other snippets
(`password-input`, `toaster`, `toggle-tip`, `tooltip`, `color-mode`) carry no
`fontSize` or radius and need no migration; `UpdatePrompt` likewise.

### 9.2 Type mapping

The seven roles live in the byte-identical `tokens.ts`, so `admin/` cannot have
its own sizes without breaking the guard the policy exists to enforce. Density
stays a `density.ts` concern — 36px controls, 40px rows, 24px gutter,
`icon.sm` — and the reading size is one size across both apps.

`fontSize="sm"` (14px, 82 sites) → `body` (15px). `"xs"` (12px, 46 sites) →
`label` for column headers, badges and meta, `bodySm` for secondary lines,
judged per site — 128 sites is too much intent to flatten with a substitution.
`"lg"` on the three `Dialog.Title`s → `cardTitle`. `"xl"` (20px) is the page
title on every out-of-shell page → `pageTitle`, which is where that role finally
gets consumers; the 52px header row cannot hold 30px and does not get one.
`"11px"`, `"10px"` and `"2xs"` → `label`, which is the floor. No role below it.

**`fontSize="40px" / "28px" / "24px"` are not type.** All eight sites set the box
size of a Material glyph inside a hand-rolled empty state (`PartnersGrid:222`,
`BrandsGrid:213`, `StandardsPage:113`, `UsersTable:224`, `CultivarsTable:245`
and `:271`, `BrandsGrid:32`). They are absorbed by `EmptyState`, which fixes its
own icon at 32px in `muted`; they do not map to a type role.

`CultivarDetailsDrawer/primitives.tsx` is the one genuine conflict: six labels at
12px/700/0.12em uppercase against `label`'s 12px/550/0.02em. Decide it inside
unit 5 and record the ruling there — either the role absorbs them and the drawer
loses its own tracking, or the drawer's section label is the same M3 list
subheader `FormSelect` and `AppSelect` already landed on.

### 9.3 Everything else

Radii: `control`, `surface`, `full`, or the indicator pair. Spacing:
`1 · 2 · 3 · 4 · 6 · 8 · 12`, `gutter`, `stack` or `section` — `density.gutter`
is already the scale step `6`, so the same rule carries unchanged.

`LoadingSpinner` → `LoadingState` at its five grid sites (`CultivarsTable:121`,
`BrandsGrid:166`, `PartnersGrid:188`, `StandardsPage:108`, `UsersTable:179`),
each skeleton matching its own geometry. `LoadingSpinner` then survives only in
`GuestRoute` and `ProtectedRoute`, per §3. Every improvised empty or error block
becomes `EmptyState` or `ErrorState`, branching on the API `code`. The ten
dialogs are `FormField`'s real workout — where the primitive either holds or
gets fixed.

Per unit: suite green, `tsc -b --noEmit` and lint clean, `check:tokens` green
**with that unit's files added to `migrated-files.json` in the same commit**, one
commit scoped by exact path, and a Chromium pass at 1440×900 and 390×800 in both
modes approved before the next unit starts. `MdStraighten`'s battery look at the
sidebar's 18px gets its one look in unit 9.

Judged from inside the file and recorded when decided: whether `ProfilePage`
(642 lines) and `PartnerBrandFormDialog` (548) are split. A split that reduces
nothing is churn — the `CultivarDetails` ruling.

Out of scope, restating §7 against `admin/` specifically: `DataTable`, `Sheet`,
and any product change — no new search, filter or column. `admin/`'s
pre-existing intra-feature barrel cycles stay; they are unrelated to P5.
