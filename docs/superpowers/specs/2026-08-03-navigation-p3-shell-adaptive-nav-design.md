# P3 — Shell and adaptive navigation (`app/`)

**Status:** approved 2026-08-03. Supersedes the P3 paragraph in
`2026-08-02-navigation-and-design-system-design.md` wherever the two differ;
that paragraph stays the source for *why* the phase exists.

**Depends on:** P2 (tokens) and P2.5 (visual foundation), both landed.
**Blocks:** P4 (AccountMenu needs a `Header` that owns the avatar slot) and
P5 (component sweep assumes `PageContainer` exists).

This document assumes no prior conversation context.

---

## 1. Objective

`app/` has no tablet layout. Between 768px and 1024px it shows a phone's
bottom bar; above 1024px it shows a centred row of pills that is neither a
rail nor a drawer. Route content is laid out inline in `App.tsx`, so every
gutter, max-width and bottom-clearance decision is made once, globally, with
no way for a route to differ.

P3 replaces both navigations with one adaptive `Navigation` that renders an
M3 navigation **bar**, **rail** or **drawer** by viewport width, and extracts
the frame into `AppShell` + `PageContainer` so the clearance rules stop being
magic numbers in a route file.

The target is a Material 3 application, built to the M3 specification rather
than to a reinterpretation of it. Where M3 and Sator's own visual direction
disagree on a navigation surface, M3 wins. This is a deliberate reversal of
the drafting assumption and is recorded in §3.

---

## 2. What exists today

| File | Role | Fate in P3 |
|---|---|---|
| `app/src/components/layout/MobileNav.tsx` | fixed bottom bar, `base`–`lg` | deleted |
| `app/src/components/layout/MobileNav.test.tsx` | 4 items, `aria-current`, landmark label | rewritten as `NavigationBar.test.tsx` |
| `app/src/components/layout/DesktopNav.tsx` | sticky centred pill row, `lg`+ | deleted |
| `app/src/components/layout/Header.tsx` | brand, language, owns the top inset | kept, one edit |
| `app/src/components/layout/Footer.tsx` | legal links | kept, re-parented |
| `app/src/App.tsx` `Layout()` | `Flex` + `Container` + `Routes` inline | collapses into `AppShell` |
| `app/src/constants/layout.ts` | `MOBILE_NAV_HEIGHT`, `MOBILE_NAV_TOTAL_HEIGHT`, `HEADER_HEIGHT`, `HEADER_TOTAL_HEIGHT_MD` | renamed and extended |
| `app/src/constants/navigation.ts` | `NAV_ITEMS`, four entries | unchanged |

Defects P3 closes:

1. **No rail.** 768–1024px gets a phone bar.
2. **Bottom clearance is unconditional.** `PageContainer`'s predecessor pads
   for the bar at widths where the bar does not render.
3. **Two navigations, two implementations of the same four links.** Their
   active-state treatments already disagree (`color` swap versus a tinted
   pill), and only one of them has a test.
4. **The frame is not a component.** No route can opt out of the max-width or
   the gutters, and there is nowhere to put per-route chrome in P5.
Also found while drafting, and **not** fixed here: `ScrollToTopButton` would
sit under the bar, but it has no call site anywhere in `app/src` (§4).

Defects P3 explicitly does **not** close: the `/profile` route still exists
and still appears in `NAV_ITEMS` — P4 deletes both.

---

## 3. Decisions

Each of these was taken deliberately. Do not relitigate without a reason that
postdates this document.

### 3.1 Scope is `app/` only

`admin/` keeps its `Header` + `Sidebar` + `MobileNav` shell. It already has a
working two-pane layout, its `Sidebar.tsx` carries superuser-role branching
that a rewrite would have to preserve, and folding it in roughly doubles the
phase. Adopting `AppShell`/`PageContainer` in `admin/` moves to P5.

The program spec's "reframes every route in both apps" is narrowed to `app/`
by this decision.

### 3.2 Breakpoints: bar `<768`, rail `768–1280`, drawer `1280+`

```
base .. md(768)     navigation bar      bottom, fixed
md(768) .. xl(1280) navigation rail     left, sticky
xl(1280)+           navigation drawer   left, sticky, permanent
```

M3's own thresholds are 600 / 840 / 1240. Sator's breakpoint scale (Chakra's
defaults, named in `tokens.ts`) is 480 / 768 / 1024 / 1280 / 1536. `md` and
`xl` are the closest fit that keeps the switches on named breakpoints instead
of introducing two one-off widths. The material consequence is that 768–1024px
tablets get the rail, which is the gap this phase exists to close.

### 3.3 M3 by the book, not a Sator reinterpretation

The navigation surfaces follow M3's published metrics and colour roles:

| Property | Value | Source |
|---|---|---|
| Bar height | 80dp | M3 navigation bar |
| Bar item | icon 24dp over label, indicator 64×32dp | M3 |
| Rail width | 80dp | M3 navigation rail |
| Rail item | icon 24dp over label, indicator 56×32dp | M3 |
| Rail FAB slot | omitted | M3 marks it optional; this app has no app-wide primary action |
| Drawer width | 360dp | M3 standard drawer |
| Drawer item | 56dp tall, icon 24dp beside label, full-width indicator, 28dp radius | M3 |
| Active indicator fill | `secondaryContainer` | M3 |
| Active label/icon | `onSecondaryContainer` | M3 |
| Inactive label/icon | `muted` (M3 `onSurfaceVariant`) | M3 |

Two knock-ons of this decision are recorded rather than argued:

- **The bar grows 60px → 80px.** Every clearance already funnels through one
  constant (P1's work), so the change is mechanical, but it takes 20 more
  vertical pixels from a small phone. The calculator screen was tuned against
  the 60px bar at a 360px viewport; re-checking it there is a completion
  condition (§8).
- **The indicator is the first tinted container in the new design language.**
  §9 of `2026-08-03-visual-direction-design.md` rules tinted containers out
  for the comparison screen. That remains true — it is a different surface —
  but P6 must now state its exception deliberately instead of inheriting a
  blanket rule.

### 3.4 No `PageHeader`

The program spec listed `PageHeader` alongside `AppShell` and `PageContainer`.
It ships with one consumer: `ComparisonPage`, which renders its own
`Heading size="md"` twice and which P6 rewrites anyway. The calculator
deliberately has no page title (`e73fc76` removed the invented form heading),
cultivars leads with search, and `/profile` disappears in P4.

One consumer is not a component. `PageHeader` is dropped from P3. If P5 or P6
produces a second real consumer, it can be introduced then, with two call
sites to design against instead of one.

### 3.5 Variant selection in JS, three pure sub-components

`Navigation` calls `useBreakpointValue` and renders exactly one of
`NavigationBar`, `NavigationRail`, `NavigationDrawer`. The three are pure:
they take `items` and `activePath` as props, call `useLanguage` for labels,
and render markup. No router hooks inside them.

The alternative — rendering all three and hiding two with
`display={{ base: …, md: … }}`, which is what the current code does — was
rejected because jsdom applies no media queries. Under CSS toggling all three
variants sit in the DOM during tests, every link is matched three times, and a
test asserting "the rail shows four items" passes at every viewport including
the ones where the rail is invisible. That is the false-green class already on
record in §9a of the visual-direction spec.

`src/test/setup.ts` stubs `matchMedia` to `matches: false`, so
`useBreakpointValue` resolves deterministically to the `base` entry in jsdom.
`SPVResult.tsx:65` already relies on this. `Navigation` therefore renders the
bar in every test that does not target a sub-component directly, and each
sub-component is tested by rendering it directly.

### 3.6 Header spans the full width; navigation sits below it

```
+--------------------------------+
|  Header  (brand, lang, avatar) |   owns env(safe-area-inset-top)
+------+-------------------------+
| rail |  PageContainer          |
| or   |    route                |
| draw |                         |
|      +-------------------------+
|      |  Footer                 |
+------+-------------------------+
```

The full-height-nav alternative (drawer from the viewport top, header over the
content column only) is more canonically M3 for a permanent drawer, but it
requires rewriting `Header`, which assumes full width, and it splits ownership
of the top inset between two components — the exact bug class P1 spent four
steps fixing. The M3 spec permits both arrangements; this one is chosen for
inset safety.

`Footer` moves inside the content column so it can never run beneath the rail
or drawer.

### 3.7 `secondaryContainer` and `onSecondaryContainer` are added as tokens

M3 names the indicator fill `secondaryContainer`. `semantic.ts` does not have
it, and its header records why the neighbouring roles were skipped: "tertiary
(no second brand colour to seed it)".

The same objection applies to secondary, and the resolution is that M3's own
tonal algorithm derives secondary from the *primary hue at reduced chroma* —
it is not a second brand colour. Sator ships no generated tonal palettes, so
the derivation is made by hand:

```ts
secondaryContainer:    _light pasture.100  _dark pasture.800
onSecondaryContainer:  _light pasture.900  _dark pasture.100
```

Those are the same values as `primaryContainer`/`onPrimaryContainer`, on
purpose, and the file already has the precedent: `success` is "deliberately
identical to primary … kept as separate roles so either can move alone."
Sator has one hue; a secondary that differed would be an invented brand
colour, which is exactly what the file header refuses to do.

A quieter `pasture.50` was drafted first and rejected on measurement: against
the bar's `surfaceContainer` background it lands near 1.1:1 and reads as
nothing at all. `pasture.100` against a neutral gray container separates by
hue, which is how M3's own baseline indicator separates too.

Measured, both directions:

| Pair | Ratio | AA text |
|---|---|---|
| `onSecondaryContainer` on `secondaryContainer`, light (`pasture.900` on `pasture.100`) | 11.71:1 | pass |
| `onSecondaryContainer` on `secondaryContainer`, dark (`pasture.100` on `pasture.800`) | 8.32:1 | pass |

Re-measured after the palette revision landed
(`2026-08-03-palette-revision-design.md`) rebuilt the pasture ramp. The ramp
step *names* this section picks are unchanged; only their hex values moved.

### 3.7a Navigation container colour is `surfaceContainer`

M3 paints the bar, rail and drawer container `surfaceContainer`, not
`surface`. `MobileNav.tsx` currently uses `surface` plus a hairline border.
P3 moves all three variants to `surfaceContainer` and keeps the hairline —
the tonal step is what makes the `secondaryContainer` indicator legible
without relying on luminance contrast.

Both tokens go into `app/` and `admin/`'s `semantic.ts` byte-identically, per
the standing duplication rule, and the CI `diff` guard covers them for free.
Measured contrast ratios for both pairings, light and dark, are recorded in
the implementation plan.

### 3.8 The navigation indicator is the first consumer of `springs`

`springs.ts` shipped in P2.5 with no consumer and a comment saying "the
animation library that consumes them arrives in P3". `motion` is already a
dependency and `MotionConfig reducedMotion="user"` is already wired at the app
root (`9523426`). §3.9 of the visual-direction spec assigns the navigation
indicator `springs.expressive.spatial.fast`.

P3 wires exactly that and nothing else: the indicator's position/size
transition between items. Colour stays a CSS transition on `durations`, per
the same section. No hover-driven animation — `app/` is a touch product.

---

## 4. Components

### `AppShell`

Owns the frame and nothing else. No routing, no data.

```tsx
<Flex direction="column" minH="100dvh">
  <Header />
  <Flex flex="1" minH={0}>
    <Navigation />              {/* rail/drawer render inline; bar is fixed */}
    <Flex direction="column" flex="1" minW={0}>
      <Box as="main" flex="1">{children}</Box>
      <Footer />
    </Flex>
  </Flex>
</Flex>
```

`App.tsx`'s `Layout` becomes `<AppShell><Routes>…</Routes></AppShell>`, with
`PageContainer` wrapping the `Routes` block.

`minW={0}` on the content column is load-bearing: without it a wide table or a
long unbroken string pushes the flex item past the viewport instead of
scrolling inside it.

### `PageContainer`

Owns horizontal gutters, max width, and top spacing only.

```tsx
maxW="8xl"  marginInline="auto"
px={{ base: 4, md: 6, xl: 8 }}
pt={4}
```

**Bottom clearance does not live here.** `Footer` renders *below* `main`, so
padding `main` leaves the footer under the fixed bar — which is why `Footer`
carries a `pb` of its own today (`Footer.tsx:58`). Clearance instead goes on
`AppShell`'s content column, the one element that wraps both `main` and
`Footer`, and it is **conditional on the variant actually rendering**:

- bar variant → `calc(${NAV_BAR_TOTAL_HEIGHT} + 1rem)`
- rail or drawer → `1.75rem`

`AppShell` reads the variant from the same `useNavigationVariant()` hook
`Navigation` uses, so the two can never disagree about which nav is on screen.
That single hook is the fix for defect 2 in §2, and `Footer`'s own `pb`
is deleted as now-duplicated.

### `ScrollToTopButton` (`components/common/`) — left alone

It pins itself at `bottom="calc(1.5rem + env(safe-area-inset-bottom))"`, which
would place it underneath an 80dp bar. It is also **never rendered**:
`grep -rn "ScrollToTopButton" app/src` returns only its own definition. Dead
code, not a live defect. P3 does not fix an unmounted component; deleting it
belongs to P5's sweep.

### `Navigation`

```tsx
const variant = useNavigationVariant()      // 'bar' | 'rail' | 'drawer'
const { pathname } = useLocation()
// renders one of the three, passing NAV_ITEMS and pathname
```

### `NavigationBar` / `NavigationRail` / `NavigationDrawer`

Pure. Signature for all three:

```ts
interface NavigationVariantProps {
  items: NavItem[]
  activePath: string
}
```

Shared by all three:

- `as="nav"`, `aria-label={t('nav.ariaLabel')}` — the key P1 added to all
  three dictionaries.
- `aria-current="page"` on exactly the active link, nothing else.
- Labels always visible. M3 permits hiding inactive labels in the bar; this
  app does not, because four Portuguese labels are the entire information
  scent of the product.
- Active detection stays exact-match on `pathname`. No nested routes exist
  today; P3 does not invent a matcher for a case that cannot occur.
- The indicator is a `motion.div` with `layoutId="nav-indicator"` scoped per
  variant, transitioned with `springs.expressive.spatial.fast`.

Variant-specific metrics are the table in §3.3.

`NavigationBar` keeps P1's inset pattern verbatim — `position: fixed`,
`pb="env(safe-area-inset-bottom)"`, `boxSizing: "content-box"` so the inset
adds to the 80dp rather than eating into it under the global `border-box`
rule.

`NavigationRail` and `NavigationDrawer` are `position: sticky`,
`top={HEADER_TOTAL_HEIGHT_MD}`, `height="calc(100dvh - ${HEADER_TOTAL_HEIGHT_MD})"`,
with `borderInlineEnd` hairline in `border`. Four items never overflow, so
neither needs internal scrolling; both get `overflowY="auto"` anyway because
the cost is zero and a fifth item is one commit away.

---

## 5. Constants

`app/src/constants/layout.ts`:

```ts
NAV_BAR_HEIGHT        = "80px"    // renamed from MOBILE_NAV_HEIGHT, 60 -> 80
NAV_BAR_TOTAL_HEIGHT  = calc(NAV_BAR_HEIGHT + env(safe-area-inset-bottom))
NAV_RAIL_WIDTH        = "80px"
NAV_DRAWER_WIDTH      = "360px"
HEADER_HEIGHT         unchanged
HEADER_TOTAL_HEIGHT_MD unchanged
```

Every existing reader of `MOBILE_NAV_*` is updated: `MobileNav.tsx` (deleted)
and `Footer.tsx` (its `pb` removed, §4). `ScrollToTopButton` becomes a new
reader — it hardcodes its offset today and sits under the bar because of it.

---

## 6. Accessibility

- One `nav` landmark on screen at a time, labelled — a direct consequence of
  §3.5. Under the rejected CSS approach there would be three.
- Every target ≥44px: the bar's 80dp rows and the drawer's 56dp rows clear it
  outright; the rail's 80×56dp item does too.
- `aria-current="page"` is the non-visual active signal, so the indicator is
  never the only carrier of that state.
- The indicator satisfies §3.7 of the visual-direction spec (never colour
  alone) through shape plus the label's weight change.
- Focus ring is the global `*:focus-visible` treatment from P2.5. Nothing
  variant-specific.
- Reduced motion is already handled globally: `MotionConfig reducedMotion="user"`
  plus the `prefers-reduced-motion` block in `globalCss`.

---

## 7. Testing

Unit tests, per variant, rendering the component directly:

- four items rendered, labels resolved through the dictionary
- `aria-current="page"` on exactly one item, given `activePath`
- `nav` landmark carries `nav.ariaLabel`
- inactive items carry no `aria-current`

`MobileNav.test.tsx` is rewritten to `NavigationBar.test.tsx` rather than
deleted — its four assertions still hold.

`Navigation.test.tsx`: under the `matches: false` stub, renders the bar and
neither of the other two.

`AppShell.test.tsx`: `banner`, `navigation`, `main` and `contentinfo`
landmarks each present exactly once.

`PageContainer` gets no unit test. Its entire behaviour is CSS values that
jsdom does not compute; a test asserting the padding string it was handed
would assert nothing.

---

## 8. Completion conditions

The phase is not done when the suite is green. jsdom proves none of the
layout, and this repo has a bug on record that a jsdom test declared fixed
while the browser still failed.

Required, all of them:

1. `.claude/skills/run-sator/scripts/verify-frontend.sh app --full` passes —
   vitest, `tsc -b --noEmit`, eslint, `npm run build`.
2. Firefox screenshots at **360px** (bar), **900px** (rail) and **1440px**
   (drawer), each showing the correct variant and correct active indicator.
3. A 360px re-check of the calculator screen against the 80dp bar,
   specifically that no control is occluded and the page still does not
   overflow horizontally — the regression `d34bde2` fixed.
4. Light and dark mode both checked at one width.
5. The token `diff` guard between `app/` and `admin/` still passes after
   `secondaryContainer` lands in both.

---

## 9. Risks

| Risk | Handling |
|---|---|
| 80dp bar re-breaks the 360px calculator layout | Completion condition 3 |
| `useBreakpointValue` flashes the base variant on first paint | Accepted. It resolves within one frame in a Vite SPA with no SSR; the alternative costs the testability in §3.5 |
| `layoutId` animation misbehaves across variant swaps | The `layoutId` is scoped per variant, so a swap unmounts one indicator and mounts another rather than animating between two layouts |
| `admin/` drifts further from `app/` | Accepted and scheduled: P5 |
| P4 lands `AccountMenu` into a `Header` P3 just touched | P3's `Header` edit is one line (it stops assuming a nav sits beneath it); P4 is unaffected |

---

## 10. Out of scope

- `admin/` (§3.1)
- `PageHeader` (§3.4)
- Deleting `/profile` or its `NAV_ITEMS` entry (P4)
- Screen transitions between routes — §3.9 item 1, not assigned to P3
- Chakra version alignment between the two apps

---

## 11. Locked, do not relitigate

Carried forward so this document stands alone:

- `app/` adopts M3 adaptive navigation, bar → rail → drawer.
  `DesktopNav.tsx` is deleted.
- `app/`'s `/profile` route folds into an avatar-triggered account sheet (P4).
- Design tokens are duplicated byte-identical across both apps behind a CI
  `diff` guard. No shared package, ever.
- Portuguese-first for user-facing strings; every new key goes into all three
  of `src/i18n/translations/{pt,en,es}.ts`.

---

## 12. Verification

Checked in Firefox (`playwright-firefox` skill) against the real
`SPVCalculator` screen, entry point temporarily swapped to mount `AppShell`
directly (bypassing the auth gate — layout checks don't need a live backend,
per this document's own §8 step 2 allowance), restored byte-exact afterward.

- **360px** — bottom bar, 80dp, indicator pill under the active
  (`Calculadora`/`Calculator`) icon. Confirmed.
- **900px** — left rail, 80dp, indicator pill, no bottom bar anywhere.
  Confirmed.
- **1440px** — left drawer, 360dp, full-row indicator. Confirmed.
- **Dark mode**, 1440px — drawer `surfaceContainer` reads as a distinct
  surface from `bg`; indicator (`pasture.800`) visible against it. Confirmed.
- **360px calculator re-check** — scrolled to the bottom of the form (the
  window itself isn't the scroll container here; had to target the button
  directly). `Calculate results` and `Clear form` are both fully visible
  above the bar, footer partner logos clear the bar too, no horizontal
  overflow (`scrollWidth` vs `clientWidth` checked programmatically). The
  `d34bde2` regression this step exists to catch did not recur.

**One defect found and fixed, not in the original plan:** `useNavigationVariant`
used Chakra's `useBreakpointValue` with its default `ssr: true`, which renders
an SSR-safe guess on first paint and corrects it in a post-mount effect once
real `matchMedia` disagrees. Under jsdom (`matchMedia` stubbed to always
report no match), the guess and the correction disagree on every mount,
forcing an extra render of whichever nav variant is active. That extra render
raced a link reference captured by `SignIn.test.tsx` out from under a
subsequent click, intermittently breaking the profile-navigation assertions
in that suite. Sator is a client-only SPA with no SSR pass to guess for, so
`ssr: false` was added to the hook call — it reads real `matchMedia`
synchronously on first render, removing the correction cycle (and the flash
noted as an accepted risk in §9) entirely rather than working around the
symptom in the test. Fixed in the Task 7 commit; `SignIn.test.tsx` re-run
clean four times in a row afterward to confirm it wasn't a lucky pass.

Also found and fixed while capturing screenshots, unrelated to the app: an
unrelated process on this machine (not started by this work) was squatting
port 5173 and silently served a different local app on the first capture
attempt, which would have produced screenshots of the wrong application
without visible failure. Re-run against port 5199 with a content assertion
(`document.body.innerText` includes `Dev Sator`) added to the driver script
before trusting any screenshot.
