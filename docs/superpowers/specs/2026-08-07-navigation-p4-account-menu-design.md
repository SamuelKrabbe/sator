# P4 — Account surface (`app/` and `admin/`)

**Status:** approved 2026-08-07. Supersedes the P4 paragraphs in
`2026-08-02-navigation-and-design-system-design.md` wherever the two differ;
that document stays the source for *why* the phase exists.

**Depends on:** P2 (tokens), P2.5 (visual foundation) and P3 (shell and
adaptive navigation), all landed on `development`.
**Blocks:** P5 — the component sweep assumes the account surface has already
claimed the header's trailing slot and that `admin`'s header owns a page title.

This document assumes no prior conversation context.

---

## 1. Objective

Both apps scatter global chrome across their headers. `app/` carries a theme
toggle, a feedback button and a language switcher permanently, plus a fourth
bottom-navigation tab that leads to a profile page. `admin/` carries a theme
toggle and a language switcher in a 52px header that has no page title at all,
and a sidebar footer that is a link with a sign-out button bolted to its side.

P4 replaces all of it with **one account surface per app, built to the same
shape**, and gives `admin/` a real Material 3 top app bar with the space that
frees up.

The surface follows the pattern Google uses for its avatar card and Apple uses
for Settings: a prominent identity block, rows that push to a detail pane, a
separated sign-out, and legal as muted footer links. It deliberately does *not*
put settings widgets — segmented controls, toggles — in the card itself.

---

## 2. What exists today

### `app/`

| File | Role | Fate in P4 |
|---|---|---|
| `src/components/layout/Header.tsx` | brand, version, `ColorModeButton`, `FeedbackDialog`, `LanguageSwitcher` | rewritten: three controls out, one avatar in |
| `src/features/auth/components/ProfilePage.tsx` (321 lines) | brand card, partner banner, copyable code, legal links, sign out | deleted; its content moves into `AccountPanel` |
| `src/App.tsx:40` | `/profile` route | deleted |
| `src/constants/navigation.ts` | `NAV_ITEMS`, four entries | drops `nav.profile`, three entries |
| `src/components/layout/Footer.tsx` | partner logos (MHM, Basso) | **untouched** |
| `src/features/feedback/components/FeedbackDialog.tsx` | dialog with its own trigger button | trigger removed, dialog opened from the panel |

### `admin/`

| File | Role | Fate in P4 |
|---|---|---|
| `src/components/layout/Header.tsx:182-184` | `ColorModeButton`, `LanguageSwitcher`, `ProfileLink` | first two deleted; `ProfileLink` becomes the compact-width panel trigger |
| `src/components/layout/Header.tsx:123` | header with no page title | gains a title slot and an actions slot |
| `src/components/layout/Sidebar.tsx:172` | footer: `RouterLink to="/profile"` + a separate sign-out `IconButton` | the row becomes the panel trigger; the icon button folds into the panel |
| `src/features/auth/components/ProfilePage.tsx` (743 lines) | avatar upload/remove, name edit, password change, superuser step-down, account deletion, legal links | **kept**; only its legal links are removed |

### Verified while drafting, so the plan does not assert it blind

- Both boot scripts already resolve a `system` preference:
  `app/index.html:26` and `admin/index.html:26` read
  `(!stored || stored === 'system') && matchMedia('(prefers-color-scheme: dark)')`.
- `next-themes` is mounted with no `defaultTheme`
  (`app/src/components/ui/color-mode.tsx:29`), so `system` is already the
  default and `setTheme('system')` works today.

**Therefore adding a "System" theme option costs one radio row and no boot
change.** Boot styles must nonetheless stay inside `@layer boot`; `theme.test.ts`
pins that and P4 does not touch it.

---

## 3. Decisions taken, and what they reverse

1. **The panel is bound to a search param, not a route.** `?account` on the
   current URL. A dedicated `/account` route was considered and rejected: it
   requires background-location state on every open so the page underneath
   stays mounted, plus a second full-page presentation for cold hits, plus a
   branch for when that state is missing. The param needs none of it — the
   route underneath always renders, and `/cultivars?account` cold-loads
   correctly.

2. **`app/`'s `/profile` is deleted outright, with no redirect.** The program
   spec required a redirect "because PWA shortcuts and bookmarks may point at
   it". Nothing has been deployed to production, so there are no bookmarks.
   **Do not reinstate the redirect.**

3. **The active pane lives in the param too:** `?account=root`,
   `?account=theme`, `?account=language`. Holding it in `useState` would make
   the Android back button close the whole sheet from a detail pane instead of
   returning to the root pane. The value is explicit rather than a valueless
   `?account`, because `URLSearchParams` serializes a valueless key as
   `account=` and round-trips badly.

4. **Both apps get the same panel shape, differing only in content.** An
   earlier draft gave `app/` an inline settings panel and `admin/` a menu of
   items; that asymmetry had no basis in either domain.

5. **No segmented controls in the panel.** Theme and language are rows showing
   their current value, pushing to a radio pane. This is what Apple's Settings
   and Google's account card do, and it means a future setting (units,
   currency, default cultivar) is one more row rather than a relayout.

6. **Feedback is not rebuilt.** The Support row closes the panel and opens the
   existing `FeedbackDialog`. Building a feedback pane would mean two
   implementations of one form, and P5 is already converting every mobile
   modal to a bottom sheet — fixing the ergonomics there fixes it once for
   every dialog, not just this one.

7. **`admin`'s page actions arrive by portal, not by hook argument.**
   See §6.

---

## 4. The panel

**New files, per app** (two independent copies, per the no-shared-package
rule):

- `src/features/auth/components/AccountPanel.tsx` — presentational, plus its
  test.
- `src/components/layout/AccountSurface.tsx` — presentation and URL, plus its
  test.

`AccountPanel` is exported through `features/auth`'s barrel; neither is behind
`lazy()`, so the barrel rule that bit four times does not apply here.

`AccountPanel` is presentational and knows nothing about how it is presented.
Root pane:

```
┌──────────────────────────────────┐
│         ╭──────────╮             │
│         │  [logo]  │             │   identity block
│         ╰──────────╯             │
│          Brand name              │
│        PARCEIRO: Basso           │
│      ABC123            ⧉         │   tap to copy
├──────────────────────────────────┤
│  Tema                 Sistema  › │
│  Idioma            Português   › │
├──────────────────────────────────┤
│  Suporte                       › │
├──────────────────────────────────┤
│  Sair                            │   destructive, separated
├──────────────────────────────────┤
│  Privacidade · Termos            │   muted footer links
└──────────────────────────────────┘
```

Detail panes (`theme`, `language`) replace the body in place: back arrow,
title, radio list with a check on the current value. Selecting a value applies
it immediately and returns to the root pane.

Content differs per app; structure does not.

| | `app/` | `admin/` |
|---|---|---|
| identity block | brand logo, brand name, `PARCEIRO: <partner>`, copyable brand code | avatar, user name, email |
| extra row | — | `Perfil ›` → the existing `/profile` page |
| task rows | Suporte | — |
| footer links | Privacidade · Termos | Privacidade · Termos |

`admin` keeps its 743-line profile page behind one row. Folding avatar upload,
password change and account deletion into a popover would be the mistake; this
is exactly Google's "Manage your Account" button.

The identity block's copy action reuses `ProfilePage`'s existing behaviour:
`navigator.clipboard.writeText`, a success toast, and a 2s check-mark state.

---

## 5. Presentation

`AccountSurface` owns presentation and the URL. One rule in both apps:

| Width | Surface | Anchor |
|---|---|---|
| `< md` | bottom-anchored `Drawer` | — (full width) |
| `>= md` | anchored popover, fixed width ~360px | `app/`: the header avatar. `admin/`: the sidebar footer row, opening upward. |

Below `md`, `admin`'s trigger is the header avatar that already exists
(`Header.tsx:82` `ProfileLink`), which stops being a `RouterLink` and becomes a
button. One component, two triggers — admin's compact layout does not get a
different information architecture.

The popover changes height when a detail pane pushes. Fix the width and
animate the height so it does not jump.

**Trigger in `app/`:** one button, minimum 48px, showing the brand logo via
`useImageURL(brand?.logo_image_id)`. Fallback order: logo → brand initials →
`LuCircleUser`. This adds an image-URL lookup to every route; it is cached, but
it is new.

**Rationale for an avatar over a three-dot overflow menu** is unchanged from
the program spec: M3 reserves the overflow menu for contextual actions that did
not fit the top app bar, not for account settings. A brand logo is
self-describing where a kebab is not, and every calculation, PDF watermark and
cultivar list in `app/` is brand-scoped, so continuously confirming which brand
you are in does product work.

---

## 6. `admin/`'s top app bar

Removing `ColorModeButton` and `LanguageSwitcher` frees the header's trailing
side. It becomes a real M3 top app bar:

- **Leading:** app name, version badge, superuser crown (all unchanged).
- **Centre:** the page title.
- **Trailing:** page actions, then the avatar trigger below `md`.

Two separate mechanisms, deliberately:

- **Title:** `usePageHeader(titleKey)` — a context provider mounted in the
  shell; each page sets a `DictKey` in an effect and clears it on unmount. A
  string is a stable dependency, so this is safe.
- **Actions:** a `<PageActions>` component that portals its children into the
  header's trailing slot. Passing JSX through a hook argument would put it in
  an effect's dependency array, where it changes identity on every render and
  loops unless every page memoizes — an invisible rule nobody follows.

Every admin grid stops rendering its own heading and hands its action buttons
up. The grids currently do both, inconsistently. Six pages must supply a title
(`admin/src/App.tsx:33-38`): `PartnersGrid`, `BrandsGrid`, `StandardsPage`,
`CultivarsTable`, `UsersTable`, `ProfilePage`. `/` redirects to `/partners`,
so it needs none.

`admin` has no feedback feature — hence no Suporte row there. That asymmetry
is content, not structure.

Also closed here, carried from P1: sign-out survives sidebar collapse without
a special case, because the trigger row renders in both collapsed and expanded
states and sign-out now lives inside the panel.

---

## 7. i18n

Portuguese-first, all three of `{pt,en,es}.ts` per app.

- New keys for: the panel title, `Tema`, `Idioma`, `Suporte`, the theme values
  (`Claro`, `Escuro`, `Sistema`), the back-arrow label, the avatar trigger's
  `aria-label`, and — in `admin` — a `DictKey` per page title.
- Reused: `auth.brandCode`, `auth.copy`, `auth.copied`, `auth.codeCopiedToast`,
  `auth.authorizedPartner`, `auth.signOut`, `legal.privacyPolicy`,
  `legal.termsOfUse`, `sidebar.myProfile`.
- Removed: `nav.profile` in `app/`. `app/`'s `header.themeLabel` was never
  added (P1 noted its absence); with `ColorModeButton` gone it is not needed.

---

## 8. Verification

Standard, mirroring CI: `cd <app|admin> && npm test && npx tsc -b --noEmit &&
npm run lint && npm run build`. Consult the `run-sator` skill before launching
anything.

Unit tests (jsdom) cover: the panel renders each row; selecting a theme calls
`setTheme`; selecting a language calls `setLanguage`; the sign-out row calls
`handleLogout`; the trigger writes `?account` to the URL; `NAV_ITEMS` has three
entries; `admin`'s header renders a title set through `usePageHeader`.

**jsdom cannot prove this phase works.** Breakpoint switching between drawer
and popover, the focus trap, the Android back button stepping from a detail
pane to the root pane and then closing, and the popover's height animation are
all browser behaviour. P4 closes only after a Firefox pass via the
`playwright-firefox` skill, as P3 got, at 390px, 800px and 1440px in both
apps and both colour modes.

---

## 9. Out of scope

- **Rebuilding `FeedbackDialog`** — P5.
- **Mobile modal ergonomics generally** — P5.
- `VERSION` is untouched; nothing here is breaking.

## 10. Carried into P5

- **`PdfPreviewDialog` should be full-screen below `md`**, not a bottom sheet:
  its own top bar with close and share, content filling the viewport, primary
  actions pinned to the bottom — the shape Nubank uses for a payment
  comprovante, and what M3 specifies as a full-screen dialog for complex tasks
  on compact screens. Decided 2026-08-07 while specifying P4.
- `FeedbackDialog` becomes a bottom sheet below `md` in the same sweep.
- Everything P1 already recorded for P5 (the remaining `100vh` sites,
  `ProfilePage.tsx:111`'s inert `flex="1"` — now moot in `app/`, since the file
  is deleted — `ScrollToTopButton`'s dead export and its z-index, and
  `Sidebar.tsx:63,259`'s redundant fragment).

---

## 11. Outcome

Checked in Firefox (`playwright-firefox` skill) against the real login flows —
`admin/` via `SUPERUSER_EMAIL`/`SUPERUSER_PASSWORD` (`api/.env`, quoted
values stripped), `app/` via a partner+brand seeded for this run through the
admin API (multipart create, 1×1 PNG logo, code from
`GET /partnerbrands/code/suggest`) since no brand seed data exists in a fresh
profile. Both apps under `./run up`, torn down after. Every check asserted a
concrete predicate (bounding box, `classList`, `history`/`?account=`, slot
child count) and printed PASS/FAIL with the measured value — no screenshot
grading. **390px, 800px, 1440px, both colour modes, both apps: 149 checks,
129 passed, 20 failed.**

**Passed cleanly, all widths and both modes, both apps unless noted:**
- Drawer below `md`, popover at `md`+, popover fixed at 360px, drawer full
  width and bottom-anchored (item 1).
- Theme selection applies immediately — `documentElement.classList` gains
  `dark` and `getComputedStyle(body).backgroundColor` changes synchronously
  — and the row reflects the new value (item 2). `next-themes` is mounted
  with `attribute="class"` in both apps, not `data-theme`; the plan's own
  §8 didn't specify which, so the check was written against the real
  attribute once found.
- Language selection applies immediately, verified by the pane's own label
  re-rendering in the new language (item 3).
- Back from a detail pane returns to the root pane, back again closes the
  surface, back again leaves the page — three distinct, verified steps, each
  in a freshly-opened tab with a deliberate prior route so the assertion
  isn't reading history left over from earlier checks in the same session
  (item 4).
- Focus is trapped inside the **drawer** and returns to the trigger on close,
  below `md` (item 5, first half — see below for the popover half, which the
  brief's own wording doesn't require).
- The popover does not jump when a detail pane pushes — positioner x
  measured before/after, delta 0px every time (item 6).
- `app/`: bottom nav has exactly three destinations, footer's MHM/Basso logos
  render in both modes (item 8, footer half only — see defect below for the
  Suporte half).
- `admin/`: the six pages (`PartnersGrid`, `BrandsGrid`, `StandardsPage`,
  `CultivarsTable`, `UsersTable`, `ProfilePage`) each show the right title in
  the header and, for the five with actions, `#page-actions-slot` has
  children; `/profile` correctly has none (item 10).

**The `md`/`lg` breakpoint question (item 9), measured as asked:** no gap and
no double-mount. `Header.tsx`'s `isSidebarVisible` and `Sidebar.tsx`'s own
copy both key off `lg` (1024px, not `md`), so the two triggers are mutually
exclusive at every width tested, including the sweep at 768/900/1000/1023/
1024px — always exactly one `Conta` button mounted. What's worth naming:
`AccountSurface`'s own drawer/popover split is a **separate**, independent
breakpoint at `md` (768px). Between 768 and 1024 the mounted trigger is still
the header avatar (`Sidebar` doesn't take over until `lg`), and by then it's
already past `md`, so it presents as a **popover** anchored to the header,
not a drawer. Comment in `Header.tsx` already names the double-mount hazard
this avoids; the `md`/`lg` split itself is a deliberate, working design, not
a bug — the plan's self-review flagged it as unverified, and it's now
verified as correct.

**Defect found, not deferred — this is core P4 behaviour, checklist item 7:**
`app/`'s Suporte row closes the account panel but the `FeedbackDialog` never
opens. Reproduced at all 3 widths × both modes (6/6), with a plain click and
again with a forced click — same result both times: the drawer/popover
closes (`panelGone` true) but no dialog-classed element and no "Enviar
feedback" text ever appears in the DOM afterward. `AccountSurface.tsx`'s
`handleOpenSupport` calls `close()` (which drives `useSearchParams` — a
react-router navigation) and `setSupportOpen(true)` synchronously in the same
handler; the symptom is consistent with the navigation's re-render discarding
the pending local-state update, but this wasn't confirmed with source-level
instrumentation, only with the reproducible black-box symptom above. **Not
fixed as part of this task** — Task 13 is verification and close-out, not a
code-fix task, and the brief says report rather than paper over. Needs a
follow-up fix before P4 can be called done; `feedback dialog usable` fails as
a direct consequence (6/6) since the dialog never opens.

**Soft finding, not a spec violation:** at `md`+ (popover variant, both
apps), focus does not return to the trigger button after Escape-closing the
popover — `document.activeElement` is `null` afterward, at every width ≥
`md` tested (`800px` and `1440px`, both modes, both apps, 8/8). The drawer
variant (`<md`) correctly returns focus every time. This tracks: Chakra/Zag
popovers are non-modal and don't trap focus by design, and the brief's own
item 5 wording ("Focus is trapped inside **the drawer** and returns to the
trigger on close") scopes the requirement to the drawer. Recorded here
because it's a real, measured a11y rough edge worth a look in P5's component
sweep, not because it blocks this phase.

**Already-verified-earlier items, re-checked cheaply per the task brief, all
still hold:** the admin account drawer no longer blurs its own content, the
admin bottom nav's indicator animates, `app/`'s footer logos and header
avatar read correctly in both colour modes.

Test partner/brand records created to reach a real `app/` login were deleted
via the admin API after the run; nothing else in the seed data was touched.
