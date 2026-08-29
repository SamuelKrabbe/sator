# Navigation & Design System Program — Design

> **Status:** approved 2026-08-02, not started. Execution begins with P0.
>
> **Read this file first.** It is the entry point for a seven-phase program
> spanning `app/` and `admin/`. Each phase gets its own implementation plan in
> `docs/superpowers/plans/` authored just before that phase runs; this document
> is the durable record of *what* and *why*, and it assumes no prior
> conversation context.

## Goal

Consolidate scattered chrome (profile, theme, language, support) into one
account surface per app, replace the bespoke navigation with Material Design 3
adaptive navigation, and put a real token foundation underneath both apps —
while fixing the accessibility and mobile-layout defects found along the way.

## Scope

- `app/` — customer PWA, mobile-first. Navigation, shell, theme, account surface.
- `admin/` — admin PWA, desktop-first. Same, adapted to a sidebar model.
- `api/` — untouched except by P0, which is a previously planned, unrelated feature that must land first for sequencing reasons (see P0).

## Non-goals

Business logic, API contracts, auth, permissions, validation rules, SSE entity
strings, and application behaviour are out of scope for P1–P6, per
`design-system-refactor.md`'s stated boundary. No API major version bump: P0's
endpoint is additive and P1–P6 are frontend-only.

---

## Decisions locked

Three forks were resolved on 2026-08-02. They are settled; do not relitigate
them during execution.

1. **`app/`'s Profile folds into the account sheet.** The `/profile` route and
   `ProfilePage.tsx` are deleted; their content (brand card, brand code, legal
   links, sign out) moves into the sheet. The bottom navigation drops to three
   content destinations.
2. **Design tokens are duplicated byte-identical across both apps, guarded by a
   CI `diff` check.** No shared package — `CLAUDE.md`'s "three independent
   components, no shared package" constraint stands. The CI guard exists
   because the two `theme.ts` files have already drifted four separate ways
   (see Findings).
3. **`app/` adopts M3 adaptive navigation** — bottom bar (compact) → navigation
   rail (medium) → navigation drawer (expanded) — as a single component.
   `DesktopNav.tsx` is deleted.

---

## Findings — current state

Verified against the working tree at commit `e223a85`.

### Layout and accessibility defects

| # | Location | Defect |
|---|---|---|
| 1 | `app/src/components/layout/MobileNav.tsx`, `admin/src/components/layout/MobileNav.tsx` | `position: fixed; bottom: 0` with no `env(safe-area-inset-bottom)`. The parent `Flex`'s `pb` does not reach a fixed child. Touch targets sit under the iOS home indicator and the Android gesture bar. |
| 2 | `app/src/components/layout/Header.tsx:85` | `position: sticky; top: 0` while the top inset is applied to the outer `Flex` in `App.tsx:14`. Once scrolled, the header pins to viewport top and runs under the status bar / Dynamic Island — guaranteed, because `index.html` sets `apple-mobile-web-app-status-bar-style: black-translucent`. The header must own its own inset. |
| 3 | both `MobileNav.tsx` | Navigation links contain only an `<Icon>` — no text, no `aria-label`, no `aria-current`. Screen readers announce the URL. WCAG 2.2 A failure (2.4.4 Link Purpose, 4.1.2 Name/Role/Value). |
| 4 | `admin/src/components/layout/Sidebar.tsx:129` | Navigation rows are `HStack role="button" onClick` with no `tabIndex` and no key handler. **The entire admin sidebar is keyboard-inoperable** — on the desktop, keyboard-oriented app. |
| 5 | `admin/src/App.tsx:25` | `pb={{ base: '70px', md: 8 }}` while `MobileNav` renders up to `lg`. Between 768px and 1024px the 60px fixed bar covers the last row of every table. |
| 6 | `app/index.html:6` | `maximum-scale=1.0, user-scalable=no` blocks pinch zoom. WCAG 2.2 AA 1.4.4 failure. Android honours it. |
| 7 | `app/src/theme.ts:13` + `app/src/App.tsx:25` | `#root` gets `paddingInline: { base: 4, md: 6 }` *and* the `Container` adds `px={{ base: 4, ... }}` — 32px of gutter on a 360px screen. Worse: the sticky `Header` respects that root padding while the fixed `MobileNav` does not, so the header floats inset while the bottom bar is flush. |
| 8 | `app/src/features/auth/components/ProfilePage.tsx:111` | `minH="100vh"` nested inside an already-`minH="100vh"` shell, and `100vh` is the wrong unit on mobile (should be `100dvh`). |
| 9 | `admin/src/components/layout/Sidebar.tsx:225` | The logout `IconButton` is gated behind `{isOpen && ...}` — **a collapsed sidebar offers no way to sign out.** Collapse state is `useState`, so it also resets on every reload. |
| 10 | both `MobileNav.tsx:20` | `zIndex="10"` as a raw number while the rest of the codebase uses `sticky` / `docked` / `modal` tokens. Toasts can render beneath the bar. |
| 11 | `app/src/components/layout/Footer.tsx:55` | `pb="76px"` with a comment explaining it is "60px nav + 16px", duplicating the `70px` in `App.tsx:21`. Two hand-maintained values for one constant, already disagreeing. |
| 12 | `app` active states | `MobileNav` uses `pasture.500`; `DesktopNav` uses `primary`; `admin/MobileNav` uses `{ _light: pasture.600, _dark: pasture.400 }`. Three greens for one concept. The active affordance in `app` is `transform: scale(1.15)` on an icon — nearly invisible and not an M3 pattern. |
| 13 | headers, both apps | `app` LanguageSwitcher is `size="sm" px={1}`; `admin` ColorModeButton is `size="sm"`; `admin` header avatar is `boxSize="28px"`. All below the 44–48px minimum that `design-system-refactor.md` itself specifies. |

### Design system state

`design-system-refactor.md` is roughly 5% implemented. Nine semantic colour
tokens exist. There are **no** spacing, radius, typography, elevation, motion,
or layout tokens.

Consequences, all present in the tree today: `borderRadius` chosen ad hoc per
component from `md | lg | xl | 2xl | full`; hardcoded dimensions (`w="84px"`,
`h="46px"`, `top="72px"`, `boxSize="28px"`, `height="60px"`); raw palette
references bypassing the semantic layer (`pasture.600`, `green.100`,
`yellow.900`, `blackAlpha.700`, `rgba(0,0,0,0.3)`), including
`var(--chakra-colors-pasture-600)` inlined into a `color` prop at
`app/src/components/layout/Header.tsx:67`; four distinct transition curves,
several applied as `transition="all"`.

### Duplication and drift

`theme.ts` is roughly 90% identical between the two apps and has already
diverged in four ways: `admin` has a `warning` palette that `app` lacks; `admin`
declares `bg` and `border` as `{ DEFAULT: { value } }` while `app` uses
`{ value }` (same token, two shapes); `app` has a `popover` slot recipe that
`admin` lacks; the dialog `maxH` is `76vh` in `app` and `90vh` in `admin` with
no recorded reason.

`components/ui/`: `tooltip.tsx` and `provider.tsx` are identical;
`color-mode.tsx`, `toaster.tsx`, and `toggle-tip.tsx` differ. `LanguageSwitcher`
(~60 lines) is verbatim in both headers. `MarkdownViewer`, `AcceptTerms`, and
`legal/assets/*` are duplicated. Chakra is pinned at `^3.31.0` in `app` and
`^3.33.0` in `admin`.

Dead code in **both** apps: `src/App.css` is the untouched Vite template
(`.logo`, `.read-the-docs`, `logo-spin`), and `src/index.css` is
imported-then-commented in `main.tsx`.

### Documentation drift

`plan.md` at the repository root states that password recovery and native
iOS/Android are out of scope. `admin/` ships forgot-password and
reset-password, so the first of those is stale.

`app-kotlin/` — an abandoned native Android prototype, documented in neither
`README.md` nor `CLAUDE.md` — was **deleted on 2026-08-02**, which makes
`plan.md`'s "no native iOS/Android" line accurate again. Only its
password-recovery line is now wrong. Does not block this program.

---

## Target design

### `app/` — avatar-triggered account sheet

The three permanent header controls (`ColorModeButton`, `FeedbackDialog`,
`LanguageSwitcher`) are replaced by **one avatar button** showing the brand
logo, with a touch target of at least 48px. It opens a `Menu` at `md` and above
and a **bottom-sheet `Drawer`** below that — a top-anchored menu on a modern
phone is out of thumb reach.

Sheet contents, in M3 account-menu order:

```
┌────────────────────────────────┐
│ [logo]  Brand name             │  identity block, promoted
│         PARCEIRO: <partner>    │  from ProfilePage
│         Code: ABC123        ⧉  │  tap to copy
├────────────────────────────────┤
│ Theme     [ Light | Dark | Sys ]│  segmented; "System" is new
│ Language  [  PT  |  EN  |  ES ]│
├────────────────────────────────┤
│ ⌾ Support / feedback           │  first list row, not buried
│ ⌾ Privacy policy               │
│ ⌾ Terms of use                 │
├────────────────────────────────┤
│ ⌾ Sign out                     │  destructive, separated
└────────────────────────────────┘
```

The `/profile` route and `ProfilePage.tsx` are deleted. The bottom navigation
becomes three content destinations — Calculadora, Cultivares, Comparação —
**with visible labels** and an M3 active-indicator pill.

The sheet's open state is bound to the router (a route or a search param) so
that the Android back button closes the sheet rather than navigating away, as
`design-system-refactor.md` requires. `/profile` must redirect rather than
404, because PWA shortcuts and bookmarks may point at it.

The sheet body is built as a standalone `AccountPanel` component so that, if
settings later grow (units, currency, default cultivar), promoting it to a full
Settings page is a one-file change.

**Rationale for an avatar over a three-dot overflow menu.** M3 reserves the
overflow menu for *contextual actions that did not fit in the top app bar*, not
for account or global settings. An avatar showing the brand logo is
self-describing where a kebab is not, and it does product work: every
calculation, PDF watermark, and cultivar list in this app is brand-scoped, and
the login credential is a brand code, so continuously confirming *which brand
you are in* has real value. This also matches Gmail, Drive, Photos, and YouTube
on Android, and iOS — which has no kebab convention at all, reserving
`ellipsis.circle` for contextual actions.

Accepted cost: one extra tap to change theme or language (both are set-once
settings), and the brand card loses its full-page canvas (it fits at the top of
the sheet).

### `admin/` — sidebar footer account menu

The account footer at `admin/src/components/layout/Sidebar.tsx:162` already has
an avatar, name, and email. That row becomes the menu trigger, opening upward:
Profile · Theme · Language · Legal · Sign out. `ColorModeButton` and
`LanguageSwitcher` are removed from `admin/src/components/layout/Header.tsx`
entirely.

The freed 52px header becomes a real M3 top app bar: app name, version, and
superuser crown on the left; **page title or breadcrumb in the centre; page
actions on the right.** Today `admin` has no page title in its header at all —
every grid renders its own heading and its own action buttons, inconsistently.
This is the larger admin win and it falls out of the refactor.

Admin mobile uses the **same sheet**, triggered by the header avatar that
already exists (`ProfileLink`). One component, two triggers — admin mobile does
not get a different information architecture.

Also fixed here: logout must survive sidebar collapse (defect 9), and collapse
state persists to `localStorage`.

---

## Material Design 3 alignment

| M3 guidance | Today | After |
|---|---|---|
| Navigation bar: 3–5 destinations, content-level, **labels always visible** | 4 destinations, one of them account, icons only, no labels | 3 content destinations, labelled |
| Active indicator is a pill behind the icon | `transform: scale(1.15)` | indicator pill, one semantic active colour |
| Overflow menu is for contextual actions that did not fit | not applicable | stays not applicable — settings go to the account surface |
| Account lives behind a top-right avatar | mixed: bottom tab in `app`, sidebar footer plus header avatar in `admin` | avatar, both apps |
| Adaptive: bar → rail → drawer | bespoke horizontal `DesktopNav` strip | one breakpoint-driven `Navigation` |
| Top app bar: title plus at most three trailing actions | no page title in either app; 3 trailing actions in `app`, 2 in `admin` | title or breadcrumb plus one avatar |
| Tonal elevation over drop shadows | raw `rgba()` shadows | elevation tokens |
| One easing system, 200–500ms | four curves, several `transition: all` | motion tokens; honour `prefers-reduced-motion`, which today only the `index.html` boot screen does |
| Touch targets at least 48dp | several at 28–36px | enforced by a size token |

The principle underneath the table is **recognition over recall**. A kebab
requires recall; a brand-logo avatar is recognition. For an outdoors, one-thumb
user who changes settings rarely, that difference is the whole argument.

---

## Technical impact

**Deleted:** `app/src/components/layout/DesktopNav.tsx`; `app`'s `/profile`
route and `ProfilePage.tsx`; the `nav.profile` entry from `app`'s `NAV_ITEMS`;
`LanguageSwitcher` and `ColorModeButton` from both `Header.tsx`; `App.css` and
`index.css` in both apps; the dead `comparison.navLabel` i18n key already
flagged in `CLAUDE.md`.

**New:** `components/layout/AccountMenu.tsx` and `AccountPanel.tsx`;
`components/layout/Navigation.tsx` (bar / rail / drawer);
`components/layout/AppShell.tsx`; `PageHeader`; `PageContainer`; `theme/` split
into `tokens.ts`, `semantic.ts`, and `recipes.ts`.

**Modified:** both `App.tsx`, both `Header.tsx`, both `MobileNav.tsx`,
`admin/Sidebar.tsx`, `app/Footer.tsx`, both `theme.ts`, both `index.html`, both
`constants/navigation.ts`, and all six i18n dictionaries (new `account.*` keys;
`nav.*` labels are now rendered on mobile, where previously they were unused).

**Breaking:** `/profile` deep links in `app`. Mitigated by a redirect plus the
router-bound sheet state.

**Test impact:** `app/src/components/layout/MobileNav.test.tsx` is tautological
today (`toHaveLength(NAV_ITEMS.length)` cannot fail regardless of nav content —
already flagged in `CLAUDE.md`); rewrite it against labels and `aria-current`.
`app`'s profile assertions move to `AccountMenu` tests. `admin`'s
`ProfilePage.test.tsx` and both `SignIn.test.tsx` are unaffected.

**Untouched:** `api/` (except P0), all business logic, auth, permissions,
validation, SSE entity strings, and — except in P0 — `DB_VERSION`.

---

## Phases

```
P0 Plan 3 (BRS) ──┬── P1 Bug fixes ── P2 Tokens ──┬── P3 Shell + Navigation ──┬── P4 AccountMenu
                  │                               │                          │
                  └───────────────────────────────┴── P5 Component sweep ─────┴── P6 Comparison
```

**Execution order: P0 → P1 → P2 → P3 → P4 → P5 → P6.** P0 and P1 have zero file
overlap and could run on parallel branches; serial is still recommended for a
single operator, because the merge overhead outweighs the saving.

### P0 — Plan 3: BRS restricted-sell

**Plan:** `docs/superpowers/plans/2026-08-01-brs-restricted-sell.md` (already
written and reviewed — do not re-plan it).
**Spec:** `docs/superpowers/specs/2026-08-01-brs-restricted-sell-design.md`

**Objective.** Keep the user's own partner logo on a BRS report while the brand
logo comes from the licensed BRS brand, and scope the calculator's standards
dropdown to that same resolved brand. Three tasks: `app/` frontend, one
read-only API endpoint, then the frontend fetch. Bumps `DB_VERSION` 5 → 6.

**Rationale for going first** — this is the part that is not obvious, so it is
recorded here in full:

1. Task 1 is written against **current line numbers and current structure** in
   `GeneratePDFDialog.tsx` (~94, ~134, ~225, ~262), and its own Context block
   warns that "the current structure is not what it looks like." That file is
   528 lines, the largest component in `app/`, and a prime P5 split candidate.
   Refactoring it first makes every reference stale and the plan dangerous.
2. Task 3 Step 6 depends on `SPVCalculator.test.tsx`'s existing select helpers.
   P5 replaces `FormSelect` with a `FormField` primitive, which would delete
   those helpers before the BRS dropdown test can use them.
3. Task 3 Step 11 is manual browser verification against a running stack, far
   easier against a stable shell than one mid-refactor.

The design-system work costs nothing by waiting; Plan 3 decays the longer it
sits.

**Depends on:** nothing. **Complexity:** medium. **Risk:** Task 1's
`resolveWatermark` change is a *composition, not a selection* — read that task's
"Context for the implementer" in full before editing. `WatermarkFallbacks`
requires both properties or it will not typecheck.

**Done when:** all three tasks' verification steps pass, including the
end-to-end check in Task 3 Step 11.

### P1 — Bug fixes

**Objective.** Fix defects 1–13 above. No design change, no new components.

**Rationale.** Zero dependency on the design work, immediate user value, and
doing it afterwards would mean touching the same code twice — P3 rewrites the
same layout files, and it should be rewriting correct code.

**Affected:** `app/src/components/layout/{MobileNav,Header,Footer}.tsx`;
`admin/src/components/layout/{MobileNav,Sidebar}.tsx`; both `App.tsx`; both
`theme.ts` (root padding only); both `index.html`; both `App.css` and
`index.css` (deleted); `app/src/features/auth/components/ProfilePage.tsx`
(defect 8 only — the file is deleted later in P4, but leaving a broken
`100vh` in place until then is not worth the argument).

**Depends on:** nothing (safe to run alongside P0). **Complexity:** low.
**Risk:** very low.

**UX outcome.** The bottom bar stops colliding with system gesture areas;
screen readers get link names; `admin` becomes keyboard-navigable; pinch zoom
is restored; gutters stop double-applying.

### P2 — Token foundation

**Objective.** Split `theme.ts` into `theme/tokens.ts`, `theme/semantic.ts`,
and `theme/recipes.ts`. `tokens.ts` covers colour, spacing, radius, elevation,
type scale, motion, layout constants (navigation heights) and safe-area
mappings. Reconcile the four existing drifts. Add a CI step that fails when
`app/src/theme/tokens.ts` and `admin/src/theme/tokens.ts` differ.

**Rationale.** Every later phase consumes tokens. Introducing them later means
touching every file twice.

**Depends on:** P1 (so the layout constants encode the corrected values, not
the buggy ones). **Complexity:** medium. **Risk:** medium — a global theme
change. Mitigate by *adding* tokens without removing existing inline props,
then migrating per phase, so no phase is a big-bang restyle.

**Done when:** both token files are byte-identical, the CI guard fails on an
intentional one-character difference, and `npm run build` plus the full test
suite pass in both apps.

### P3 — Shell and adaptive navigation

**Objective.** Introduce `AppShell`, `PageContainer`, and `PageHeader`. Replace
`DesktopNav` and `MobileNav` in `app/` with one `Navigation` component
rendering bar → rail → drawer by breakpoint. Fix inset ownership so the header
carries its own top inset and the navigation carries its own bottom inset.

**Depends on:** P2. **Complexity:** medium-high. **Risk:** medium — it reframes
every route in both apps.

**UX outcome.** Labelled navigation with an M3 active indicator, correct safe
areas, consistent gutters, and a real tablet layout in `app/` where none exists
today.

### P4 — AccountMenu

**Objective.** The account surface described in *Target design* above: avatar
plus sheet in `app/` with `/profile` folded in and deleted; `admin/` controls
moved to the sidebar footer; `admin/` header gains a page title.

**Depends on:** P2, P3 — the avatar lives in the shell's header. **Complexity:**
medium. **Risk:** medium — `/profile` deep links, and i18n across three locales
in two apps.

**UX outcome.** One settings model per app, one fewer bottom-nav tab, larger
touch targets, brand identity permanently visible.

### P5 — Component set and screen sweep

**Objective.** Build `EmptyState`, `ErrorState`, `LoadingState`, `FormField`,
`SearchBar`, `Sheet`, and a `DataTable` slot recipe with a compact variant for
`admin`. Migrate every screen onto the tokens and primitives.

**Rationale.** Four admin grids hand-roll their own table, pagination, and
search. Neither app has a full empty/error/loading set. Every mobile modal is
currently a top-anchored dialog rather than a bottom sheet.

**Depends on:** P0, P2, P3. **Complexity:** high — the widest diff in the
repository. **Risk:** merge conflicts; run only after P0–P4 are merged, and
parallelise per screen rather than per component.

**Must follow P0** — it touches `GeneratePDFDialog.tsx`, `SPVCalculator.tsx`,
`SPVResult.tsx`, `PdfPreviewDialog.tsx`, and both of their test files, all of
which P0 edits against current line numbers.

### P6 — Comparison rework

**Objective.** Implement `comparison-system-refactor.md`.

**Note that document is mis-titled.** It is not a "limit to two" tweak. It
specifies a two-column comparison, five derived agronomic and economic metrics
(pure-viable-seed advantage, established-plant advantage, plants per hectare,
cost per established plant, investment efficiency index), best-value
highlighting, and an auto-generated narrative technical report. It is a sales
argument engine.

**Depends on:** P0, P5. **Complexity:** high. **Risk:** two unresolved
questions, both of which must be answered before this phase is planned:

1. **Where do the formulas live?** `CLAUDE.md` names `api/` as the source of
   truth for business rules, but comparison state is client-only
   `sessionStorage`. These five formulas would exist only in the browser.
2. **`pricePerKg` is required by the spec but `ComparisonCard` omits it** —
   along with `plantationLineSpacing`. Already recorded in `CLAUDE.md` as a
   plan gap rather than an implementation defect.

**Carried-forward consequence of P0 that will not surface on its own.** After
P0's Task 3, `useSpvCalculator` returns **BRS-resolved** standards as
`standards`. `useComparisons` snapshots record a standard name and PMS, so a
snapshot taken against a BRS cultivar carries a standard from the resolved
licensed brand rather than the session's own brand — and the entry has no field
recording which resolution applied. Two snapshots that look identical on screen
could originate from different brands' standards, and
`comparison-system-refactor.md` places exactly such a pair side by side with
cost-per-plant and efficiency metrics. **Comparison entries need a
`resolvedBrandId` stamp**, following the same discipline `CLAUDE.md` already
mandates for brand-scoped IndexedDB stores.

---

## Model assignment

Plan quality sets the model floor. Where a plan carries literal code for every
step, the implementer transcribes and verifies rather than designs, and a
smaller model is safe. Where a task's plan describes an outcome rather than
showing the code, or where the surrounding structure is deceptive, use Opus.

**Main operator, every phase:** Opus 5 at *medium* effort. Design judgment
lives in this document and in the per-phase plans; orchestration is dispatch,
read the report, spot drift, decide go/no-go.

**Reviewer subagent:** match or exceed the implementer. Run the final
whole-phase review on Opus regardless of what implemented the tasks.

| Phase | Implementer | Note |
|---|---|---|
| P0 Task 1 — `resolveWatermark` | **Opus 5** | The plan warns its own structure is deceptive; four interacting edits, and the failure mode is a compliance bug — the wrong brand mark on a BRS report. |
| P0 Task 2 — Go endpoint | Sonnet 5 | Complete Go source, interface, and wiring lines are in the plan. |
| P0 Task 3 — `brsApi`, `DB_VERSION`, hook | Sonnet 5 | Full module in the plan; the five test cases are enumerated but not written out, so read `app/src/features/brs/api.test.ts` first as the plan instructs. |
| P1 | mixed — see that plan's own table | Haiku 4.5 for the mechanical task, Opus 5 for the sidebar. |
| P2 tokens | **Opus 5** | Reconciling four existing drifts and choosing the token taxonomy is design work, not transcription. |
| P3 shell + navigation | **Opus 5** | New adaptive component; no prior art in either app. |
| P4 AccountMenu | **Opus 5** | New surface, route-bound sheet state, deletes a route. |
| P5 component sweep | Sonnet 5 per screen, **Opus 5** for the primitives | Build the primitives on Opus, then the per-screen migration is repetitive and parallelisable. |
| P6 comparison | **Opus 5** | Derived agronomic and economic formulas; correctness matters commercially. |

## Constraints carried from `CLAUDE.md`

- Three independent components; no shared package. Conventions parallel only.
- Frontend feature modules are imported through their barrel `index.ts` only.
- Portuguese-first for user-facing strings; add keys to all three of
  `{pt,en,es}.ts` in whichever app is being changed.
- Any `app/` store holding brand-scoped data must stamp `sessionBrandId` and
  treat a mismatch as a cache miss.
- Root `VERSION` is the source of truth; never hand-edit the per-directory
  copies. Nothing in this program is breaking, so nothing here bumps it.
- Never merge to `main` without being asked.
- Verification, mirroring CI: `cd api && gofmt -l . && go vet ./... && go test -race ./... && go build ./...`;
  `cd <app|admin> && npm test && npx tsc -b --noEmit && npm run lint && npm run build`.
  Consult the `run-sator` skill before launching anything.

## Open questions

Neither blocks P0–P5.

1. **Do the comparison formulas live in the client or in `api/`?** Must be
   answered before P6 is planned. `CLAUDE.md` names `api/` as the source of
   truth for business rules, but comparison state is client-only
   `sessionStorage`.
2. **`plan.md`'s password-recovery line is stale** — `admin/` ships the
   feature. Cosmetic; fix whenever that file is next touched.

*Resolved 2026-08-02:* `app-kotlin/` was deleted.

---

## P1 outcome and items carried into later phases

P1 completed 2026-08-02 (commits `4dd8984`..`157893a`). All thirteen defects
in the table above have real fixes, verified by a whole-branch review. One
sub-check was not exercised: Task 5's "last table row sits behind the bottom
bar at 800px" browser check, which actually belongs to Task 4's fix and whose
harness rendered no route content.

Two defects in the plan's own literal code were caught in review and
overridden — noted here because both are the kind of error a plan-following
implementer ships silently:

- Task 2's header `h` baked `env(safe-area-inset-top)` into the height *and*
  added it as `pt` under `boxSizing: content-box`, double-counting the inset.
- Task 5's `ProfileLink` fix used `m="4px"` to reach a 44px target; margin is
  outside the border box and does not enlarge the hit area.

**Must be written into the P4 brief:**

- `app/src/components/layout/Header.tsx`'s `<ColorModeButton />` is still bare:
  `size="sm"` (32px, under the 44px floor P1 set) with the Chakra-generated
  hardcoded English `aria-label`. `admin` got both fixed in P1; `app` has no
  `header.themeLabel` key at all. P4 removes `ColorModeButton` from both
  headers, which resolves it — but until then the two apps are inconsistent.

**Must be written into the P5 brief:**

- Defect 8's `100vh` fix stopped at `app`'s `ProfilePage`. Still nested inside
  the shell: `admin/src/App.tsx:14` (`h="100vh"`),
  `app/src/features/cultivars/components/CultivarList.tsx:35`, and seven
  `admin` call sites (`ProfilePage.tsx:338`, `CultivarsTable.tsx:112,122`,
  `PartnersGrid.tsx:171`, `BrandsGrid.tsx:164`, `UsersTable.tsx:178,188`,
  `StandardsPage.tsx:56`).
- `app/src/features/auth/components/ProfilePage.tsx:111`'s `flex="1"` is inert
  — its parent is a `Container`, not a flex container.
- `app/src/components/common/ScrollToTopButton.tsx` is exported from the barrel
  with zero consumers. If it is ever revived: its `zIndex={1000}` now sits
  *below* `MobileNav`'s `zIndex="sticky"` (1100), and its
  `bottom: calc(1.5rem + inset)` puts it inside the bar's band, so it would
  render behind the bar.
- `admin/src/components/layout/Sidebar.tsx:63,259`: `<>...</>` wrapping a
  single `<Flex>`, left over from P1's rewrite.
- `admin/src/components/layout/Header.tsx:34`: the language trigger guarantees
  44px on height only, no `minW`. Same in `app`.

**Deferred with a ruling, not lost:**

- `admin/src/components/layout/Sidebar.tsx:39,49` reads and writes
  `localStorage` unguarded inside a render-phase initializer, which throws
  `SecurityError` when storage is disabled. Deferred because
  `admin/src/i18n/LanguageProvider.tsx:20` is equally unguarded and mounts
  above it — guard both together or neither. Precedent for the guard:
  `admin/src/features/legal/hooks/useLegalAcceptance.ts:11-19`.
- `admin/src/components/layout/Sidebar.tsx:35` uses `xl` for `isDesktop` while
  everything else agreed on `lg`, so between 992-1280px the permanent sidebar
  collapses on every nav click. Pre-existing, preserved verbatim by P1; P3
  replaces this control anyway.
- `admin/src/components/layout/Header.tsx:163-176`: the superuser crown is
  still `Flex` + `role="button"` + `tabIndex={0}` with no key handler — the
  same defect-4 pattern P1 removed from the sidebar.
- `admin` lint carries 5 pre-existing errors in the Chakra CLI-generated
  `src/components/ui/{color-mode,toaster}.tsx`. P1 did not grow the count.

---

## Defect found during P0 Step 11 verification (2026-08-02) — needs a phase

`app` requests `GET /cultivars` while the user is still on the sign-in page,
receives `401 authentication required`, and nothing refetches after the session
cookie is established. Observed in a real browser against a real backend: three
401s before login, then zero `/cultivars` requests after a successful login and
navigation to `/`. The cultivar dropdown stays empty until a manual page reload.

An existing IndexedDB cache masks this for returning users, so it bites hardest
on a first-ever login or after a cache clear — exactly the new-customer path.

**Fixed 2026-08-02, commit `a050a59`.** Root cause: `CultivarsProvider` mounts
above the router, and its bootstrap effect depended only on `[]`-dep callbacks,
so it ran exactly once — on the sign-in page — and never again. `useStandards`
never had the bug because its callbacks are keyed on `sessionBrandId`, so they
change identity when the brand lands and its bootstrap re-runs. The fix keys
`CultivarsProvider`'s bootstrap the same way. Verified against a real backend:
`200 /cultivars` and `200 /cultivars/detailed` now fire immediately after login,
and the dropdown populates with no reload.

The other bootstrap fetches were audited at the same time and are fine:
`standards` is keyed on `sessionBrandId`; `partners` is consumed by `Footer` and
`PartnerBanner`, which only mount inside the authenticated layout; `brs_brand` is
fetched on demand inside `GeneratePDFDialog`.

**Still open, separate defect:** `/events` (SSE) also never recovers after login.
`EventsProvider` sits above `AuthProvider`, connects once, 401s, and its own 3s
retry loop was observed firing repeatedly *before* login but producing no
successful connection in the 25 seconds after it. Not yet root-caused — the
retry loop looks correct on reading, so the reason it stops needs its own
investigation. Consequence if confirmed: SSE-driven re-sync and notifications are
dead for the whole session on a fresh login, which is broader than this fix.

---

## P2 design decisions (2026-08-02)

Planned in a dedicated session, informed by a source at the repo root neither
this document nor its author had read at design time:
`design-system-refactor.md`. It is the deeper brief M3 alignment answers to;
where it and this document's summary disagreed, the deeper brief won, and
where both under-specified "fluid, Google/Apple-like" motion, M3's own
Expressive motion system was pulled in. These decisions bind P3–P6 and are
not open for relitigation without a reason recorded here.

**File layout, both apps identical:** `src/theme.ts` deleted, replaced by
`src/theme/{tokens,semantic,springs,recipes,index}.ts`. `tokens.ts`,
`semantic.ts`, and `springs.ts` are byte-identical across `app`/`admin` and
CI-guarded (three separate `diff` steps, so a failure names its layer).
`recipes.ts` is intentionally *not* guarded — `admin` needs a compact
`DataTable` variant and `app` needs a bottom-sheet recipe that has no admin
equivalent; forcing those identical would mean shipping dead recipes or
abandoning recipes altogether, the worse outcome.

**Scale values (spacing, radii, sizes, fontSizes, durations, easings,
z-index) are Chakra v3 defaults, verbatim** — confirmed identical between
`app`'s Chakra 3.31.0 and `admin`'s 3.33.0 except `keyframes` (an unrelated
collapse-animation fix), so a shared literal file is safe across the
version skew. Declaring a different numeric scale was considered and
rejected: M3's spacing grid is 4dp with 8dp rhythm, which is what Chakra's
scale already is, so keeping it is the M3-correct choice, not a
conservative one. 8px-rhythm layout tokens (`gutter`, `section`, `stack`)
are added on top for P3–P5 to build against.

**Colour roles — M3 working subset, not the full role graph.** Adds
`on*` pairs (`onPrimary`, `onDanger`, `onWarning`, `onSuccess`, `onInfo`)
so text-on-colour contrast is a lookup rather than a guess; `*Container`
pairs for tonal chips/badges; `surfaceContainer` levels
(`lowest`/`low`/`DEFAULT`/`high`/`highest`) for tonal elevation; `outline`
+ `outlineVariant` for borders. Skips `tertiary`, `inverseSurface`,
`scrim`, and generated tonal palettes from the pasture seed — no second
brand colour exists to seed `tertiary`, and a generated tonal ramp from
`#2F934F` is not guaranteed to match the shipped brand green. `primary`,
`danger`, `warning`, `success`, `info` become `{ DEFAULT, hover, active }`
groups (nested `{ value }` shape, matching `admin`'s existing `bg`/`border`
shape — `admin` was not the drifted file, `app` was). Flat aliases
(`muted`, `primaryHover`, `dangerHover`) are kept pointing at the nested
tokens so P1's `color="primary"` / `color="muted"` call sites need no
edit; P5 migrates them to the full paths.

**Elevation — hybrid, tonal first.** `surfaceContainer` tonal levels carry
structural depth (cards, sheets, rails) and read correctly in dark mode,
where shadows barely register. Overlays (menu, popover) get translucency +
backdrop blur, matching the existing toast recipe's frosted-glass
treatment. Shadows are reserved for genuinely floating elements (dialog,
drawer) and are named by role (`card`, `popover`, `dialog`, `drawer`), not
by number.

**Typography — full M3 15-style scale**, `display/headline/title/body/label`
× `large/medium/small`, each a Chakra `textStyle` (fontSize + fontWeight +
lineHeight + letterSpacing) rather than a bare fontSize. Confirmed
`textStyle="x"` resolves as a single prop expanding to all four CSS
properties. Pure data cost in the guarded file; P5 never has to invent a
text style ad hoc again.

**Motion — M3 Expressive spring physics, not CSS durations.** Source:
`ExpressiveMotionTokens.kt` / `StandardMotionTokens.kt`,
androidx.compose.material3 (exact values, not the blog post's illustrative
example scheme, which differs). Both schemes ship; Expressive is the
default, Standard available for utilitarian contexts.

| scheme | spatial default | spatial fast | spatial slow | effects (all speeds) |
|---|---|---|---|---|
| expressive | ζ=0.8 k=380 | ζ=0.6 k=800 | ζ=0.8 k=200 | ζ=1.0, k=1600/3800/800 |
| standard | ζ=0.9 k=700 | ζ=0.9 k=1400 | ζ=0.9 k=300 | ζ=1.0, k=1600/3800/800 |

Spatial (position/size/shape/rotation) is allowed to overshoot; effects
(colour/opacity) never bounces — ζ=1.0 exactly, identical across both
schemes. `springs.ts` carries both the damping *ratio* (M3's unit) and the
derived absolute damping coefficient `c = 2ζ√(k·m)`, m=1, that the
animation library actually consumes — the conversion is the one place a
transposed digit ships a visibly wrong spring, so P2 includes a test that
recomputes `c` from `ζ` and `k` and asserts it matches the shipped
constant. CSS duration/easing tokens (`quick` 150ms / `standard` 250ms /
`expressive` 400ms + M3 easings) ship alongside for hover/focus/colour
transitions that should stay CSS, not JS.

The spring *values* ship in P2 as typed, tested data with no new
dependency. The animation library (`motion`, npm package `motion/react`,
successor to framer-motion) is installed in **P3**, the first phase with
an animated surface (rail/drawer/sheet transitions) to verify against —
installing it in P2 would be an unverified bundle-size regression.
`prefers-reduced-motion` is handled once, globally: a CSS rule in
`theme/index.ts` collapsing transition/animation durations, plus
`MotionConfig reducedMotion="user"` at the P3 app root. Today only
`index.html`'s boot screen respects it.

**Safe-area insets are spacing tokens** (`safeTop`/`safeBottom`/`safeLeft`/
`safeRight`, each `env(safe-area-inset-*)`), consumed by P3's shell.

**Breakpoints and icon sizes are declared explicitly** in `tokens.ts`
(values equal to Chakra defaults) so they are named tokens rather than
implicit defaults nobody can point at.

**Deferred to P5, not decided here:** `design-system-refactor.md` names
components with a `Sator*` prefix (`SatorButton`, `SatorCard`,
`SatorDialog`); this document's *Technical impact* section names them
unprefixed (`EmptyState`, `FormField`, `PageHeader`). Two different naming
conventions for the same deliverable — resolve before P5 is planned, don't
let both land.

**`design-system-refactor.md`'s "8px spacing system" is deliberately not
implemented as a scale replacement** — see spacing note above. This is the
one place this session overrode the older document rather than deferring
to it, and the reasoning is recorded here so it reads as a decision, not
an oversight.

---

## P2 outcome and items carried into later phases (2026-08-03)

P2 completed 2026-08-03, commits `44bad61`..`f064627` (8 commits, plan +
6 tasks + 1 fix wave). Both apps green on `npm test`, `tsc -b --noEmit` and
`npm run build`; `admin` lint sits at exactly its 5 pre-existing errors.
Whole-branch reviewed, verdict ready to merge.

Each app now carries `src/theme/{tokens,semantic,springs,recipes,index}.ts`
plus `theme.test.ts` and `springs.test.ts`; `src/theme.ts` is deleted in both.
`.github/workflows/design-tokens-ci.yml` diffs the three guarded layers, one
step per layer, and was observed both passing and failing on a deliberate
one-character break.

**Two values were changed mid-phase and are NOT what the P2 design decisions
above describe.** Both were WCAG AA failures found in review, approved by
Samuel, and the plan document was corrected to match what shipped:

- Dark `outline` is `gray.400`, not `gray.500`. The original was measured
  against `gray.900` only; on the elevated tonal surfaces it also sits on it
  fell under the 3:1 floor (2.16 on `gray.700`, 1.60 on `gray.600`).
- The light `warning` chain is `.500`/`.600`/`.700`, not `.600`/`.700`/`.800`.
  Black on the old active step is 3.80:1. The whole chain moved, so light
  `warning.DEFAULT` is now a visibly brighter yellow (`#DE911D` → `#F0B429`).

**Two visual changes shipped, both worth eyes in P5's pass:**

- Light `primary` `pasture.600` → `pasture.700` (the planned AA fix; `.600`
  was 3.88:1 on white). Light `primaryHover` moved `.700` → `.800` with it.
- `app`'s legal pages change appearance. Moving `bg`/`border` to the nested
  `DEFAULT` shape also un-broke Chakra's default sub-tokens, which were
  silently not painting under the old flat shape. Affects
  `app/src/features/legal/components/LegalPage.tsx:26,74` and
  `MarkdownViewer.tsx:90,106,123,150,156`. A fix, not a regression — `admin`
  was already nested — but nothing had recorded it.

**Must be written into the P5 brief:**

- `muted` light (`gray.500`) is 3.81 on `surfaceContainer.high` and 3.27 on
  `.highest`. Inert only because nothing renders on the tonal levels yet; the
  first muted text placed on one ships an AA failure. This is a P5 line item,
  not a note.
- Dark `outline` (`gray.400`) is 3.02 on `surfaceContainer.highest` — clears
  3:1 but is the tightest margin in the ladder. The mitigation is a P5 rule:
  no dark surface lighter than `gray.600`.
- Role-named shadows (`card`/`popover`/`dialog`/`drawer`) exist while the
  recipes still use numeric ones (`boxShadow: "md"` at
  `app/src/theme/recipes.ts:36,70,122,145`, `admin` `:36,70,122`). Most
  visible at `popover`, which has both. P5 retargets them or they stay dead.
- The 15 M3 `textStyle`s and the tonal `surfaceContainer` levels have no
  consumer yet. Same deal.
- `Sator*`-prefixed vs unprefixed component naming is still unresolved — see
  the P2 design decisions section above. Settle it before P5 is planned.

**Deferred with a ruling, not lost:**

- `app` is on Chakra 3.31.0, `admin` on 3.33.0. The CI guard diffs source
  bytes, so identical bytes could in principle resolve differently across the
  skew. Every ramp and role P2 touches was verified to resolve identically on
  both today, so there is no live defect — but the guard structurally cannot
  catch this. Align the versions in a later phase.
- `design-tokens-ci.yml` does not guard `theme.test.ts`, which is also kept
  byte-identical. One added `diff` step whenever that workflow is next
  touched.
- The reduced-motion test asserts Chakra-internal shape (`@layer base`
  wrapper, `&`-prefixed selectors), verified identical on both installed
  versions. A Chakra upgrade would fail it loudly at the assertion rather
  than silently. If it is ever touched, the better form is walking
  `getGlobalCss()` and matching keys by regex — dependency-free and not
  coupled to internals.
- `springs.ts` has no consumer in either app. **P3 owns wiring it**, together
  with installing `motion` and adding `MotionConfig reducedMotion="user"` at
  each app root.

**Decision still unassigned, and it blocks P5 being worth running.** No phase
owns the visual-direction decision — type hierarchy, density, screen
restraint, motion character. P5 as specced is a component-and-screen sweep,
which produces *consistent* but not *considered*; run as written it would make
the current look uniform rather than better. P2 also inherited Chakra's
spacing, radii and fontSize scales verbatim, which is the single biggest
reason the result would still read as templated — the tokens are now the one
place to override them. Samuel's stated bar, in his own words on 2026-08-03,
is that people should look at the app and say it "was made by google or
apple, for it's so good and professional and polished, and fluid". Run
`superpowers:brainstorming` on visual direction before P5 is planned and make
that session's output P5's brief. Note "keep the SATOR visual identity" means
keep the brand, not the current look.
