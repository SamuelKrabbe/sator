# P1 — Layout & Accessibility Bug Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the thirteen layout and accessibility defects catalogued in the P1 section of the program spec, without introducing any new design, component, or token.

**Architecture:** Five independent tasks — three in `app/`, two in `admin/`. Each is a self-contained correction to existing layout components. The only new files are a `constants/layout.ts` per app, which replaces the four disagreeing hardcoded navigation-bar heights (`60px`, `70px`, `76px`) with one exported constant. That constant is deliberately *not* a theme token: promoting it to one is P2's job, and doing it here would front-run that phase.

**Tech Stack:** React 19 + TypeScript + Chakra UI 3 + react-router 7 + Vite; vitest + @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-08-02-navigation-and-design-system-design.md` (defect table in the *Findings* section; this plan implements defects 1–13)

## Model Assignment

The lever here is that this plan carries **literal code for every step**, so an
implementer transcribes and verifies rather than designs. That is what makes a
smaller model safe on most tasks. If a subagent reports that the plan does not
match what it finds in the tree, that is the signal to escalate to Opus — not
to improvise.

| Task | Model | Why |
|---|---|---|
| 1 — `app` bottom nav | Sonnet 5 | Full component source in the plan; the only judgment is the `content-box` interaction, which the Context block states outright. |
| 2 — `app` header inset, gutters | Sonnet 5 | Four small edits, all with exact replacement code. |
| 3 — viewport, `dvh`, dead CSS | Haiku 4.5 | Mechanical. Two meta-tag edits, one prop change, four deletions gated behind a verification `grep`. |
| 4 — `admin` bottom nav, padding | Sonnet 5 | Mirrors Task 1 with full source. |
| 5 — `admin` sidebar | **Opus 5** | Largest diff in the plan, a new test file in an app with no component tests, and a three-way `localStorage` default that is easy to get subtly wrong. This is the task whose test design had real bugs on first draft. |

**Reviewer subagent:** match or exceed the implementer — Opus reviews Task 5,
Sonnet reviews the rest. Run the final whole-phase review on Opus regardless.

**Main operator:** Opus 5 at *medium* effort. The design judgment is already
committed to this document; orchestration is dispatch, read the report, spot
drift, decide go/no-go. High effort re-derives what the plan already states.

## Global Constraints

- No new components, no design tokens, no visual redesign. P1 fixes bugs only — the M3 active-indicator pill, the adaptive rail, and the account sheet all belong to P3/P4.
- Frontend feature modules are imported through their barrel `index.ts` only.
- Portuguese-first for user-facing strings; every new key goes into all three of `src/i18n/translations/{pt,en,es}.ts` in whichever app is being changed.
- `app/` and `admin/` are independent — no shared package. The same fix applied to both is written out twice, on purpose.
- Nothing in this plan is breaking. Do not touch `VERSION` or run `./bump-version.sh`.
- Verification for either app: `cd <app|admin> && npm test && npx tsc -b --noEmit && npm run lint && npm run build`.
- Never commit unless the step says to, and never push. Never merge to `main`.

---

## File Structure

**Task 1 — `app/` bottom navigation:**
- Create: `app/src/constants/layout.ts`
- Modify: `app/src/components/layout/MobileNav.tsx`, `app/src/components/layout/Footer.tsx`, `app/src/App.tsx`, `app/src/i18n/translations/{pt,en,es}.ts`
- Test: `app/src/components/layout/MobileNav.test.tsx`

**Task 2 — `app/` header inset and root gutters:**
- Modify: `app/src/components/layout/Header.tsx`, `app/src/App.tsx`, `app/src/theme.ts`

**Task 3 — cross-app viewport, units, and dead CSS:**
- Modify: `app/index.html`, `admin/index.html`, `app/src/features/auth/components/ProfilePage.tsx`, `app/src/main.tsx`
- Delete: `app/src/App.css`, `app/src/index.css`, `admin/src/App.css`, `admin/src/index.css`

**Task 4 — `admin/` bottom navigation and content padding:**
- Create: `admin/src/constants/layout.ts`
- Modify: `admin/src/components/layout/MobileNav.tsx`, `admin/src/App.tsx`, `admin/src/i18n/translations/{pt,en,es}.ts`
- Test: `admin/src/components/layout/MobileNav.test.tsx` (new file — `admin/` has no component tests yet)

**Task 5 — `admin/` sidebar and header controls:**
- Modify: `admin/src/components/layout/Sidebar.tsx`, `admin/src/components/layout/Header.tsx`
- Test: `admin/src/components/layout/Sidebar.test.tsx` (new file)

Tasks 1–3 and 4–5 are independent of each other; within each app the order matters, because Task 2 edits lines Task 1 leaves in place.

---

### Task 1: `app/` bottom navigation — safe area, labels, accessible names

Fixes defects 1, 3, 10, 11, and the `app` half of 12.

**Files:**
- Create: `app/src/constants/layout.ts`
- Modify: `app/src/components/layout/MobileNav.tsx` (full rewrite, currently 44 lines)
- Modify: `app/src/components/layout/Footer.tsx:55`
- Modify: `app/src/App.tsx:21`
- Modify: `app/src/i18n/translations/pt.ts:83`, `en.ts`, `es.ts` (the `nav` section)
- Test: `app/src/components/layout/MobileNav.test.tsx`

**Interfaces:**
- Consumes: `NAV_ITEMS` from `@/constants/navigation` (unchanged), `useLanguage` from `@/i18n` (unchanged).
- Produces: `MOBILE_NAV_HEIGHT: string` and `MOBILE_NAV_TOTAL_HEIGHT: string` from `@/constants/layout`, both consumed by Task 2 and by P3 later.

**Context for the implementer — read before editing:**

1. `MobileNav` is `position: fixed`. A fixed element is **not** affected by padding on any ancestor, so the `pb="env(safe-area-inset-bottom)"` currently on the outer `Flex` in `App.tsx:15` never reaches it. The bar must carry the inset itself.
2. The global `*` rule in `app/src/theme.ts:19` sets `box-sizing: border-box`. With border-box, `height` plus `paddingBottom` would *not* grow the element — the padding would eat into the 60px. `boxSizing="content-box"` on the bar is therefore required for the inset to add to its height rather than shrink its content.
3. `useLanguage()` has a working default in `LanguageContext.ts:47` that resolves to Portuguese, so `MobileNav` can call it and the existing test still renders without a `LanguageProvider`.
4. Do **not** add an M3 active-indicator pill here. Defect 12 in this phase is only "three different greens for one concept" plus an illegible `transform: scale(1.15)` affordance — the fix is one semantic colour plus the label weight. The indicator pill is P3.

- [ ] **Step 1: Add the `nav.ariaLabel` key to all three dictionaries**

In `app/src/i18n/translations/pt.ts`, inside the existing `nav` section (line 83):

```ts
  nav: {
    ariaLabel: 'Navegação principal',
    calculator: 'Calculadora',
    cultivars: 'Cultivares',
    comparison: 'Comparação',
    profile: 'Perfil',
  },
```

In `app/src/i18n/translations/en.ts`, same section: `ariaLabel: 'Main navigation',`
In `app/src/i18n/translations/es.ts`, same section: `ariaLabel: 'Navegación principal',`

Add the key first in each file so the object order matches across dictionaries.

- [ ] **Step 2: Write the failing tests**

Replace the body of `app/src/components/layout/MobileNav.test.tsx` with:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { MobileNav } from './MobileNav'
import { system } from '@/theme'

function renderNav(route: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter initialEntries={[route]}>
        <MobileNav />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('MobileNav', () => {
  it('renders a link for every nav item, including profile', () => {
    renderNav('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison', '/profile'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderNav('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  })

  it('marks only the current route with aria-current', () => {
    renderNav('/cultivars')
    expect(screen.getByRole('link', { name: 'Cultivares' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Calculadora' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderNav('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
```

The first test is the pre-existing one, kept verbatim so this task cannot silently change the destination list — that change belongs to P4.

- [ ] **Step 3: Run the tests to verify the new ones fail**

Run: `cd app && npm test -- MobileNav`
Expected: the first test PASSES; the other three FAIL — links have no accessible name (the anchors contain only an `<Icon>`), there is no `aria-current`, and there is no `navigation` landmark.

- [ ] **Step 4: Create the layout constants**

Create `app/src/constants/layout.ts`:

```ts
// The bottom navigation bar is position: fixed, so every element that would
// otherwise sit underneath it has to reserve its height by hand. This was
// previously spelled 60px, 70px and 76px across three files that disagreed
// with each other.
export const MOBILE_NAV_HEIGHT = "60px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;
```

- [ ] **Step 5: Rewrite `MobileNav`**

Replace the whole of `app/src/components/layout/MobileNav.tsx` with:

```tsx
import { Flex, Icon, Text } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/constants/navigation';
import { MOBILE_NAV_HEIGHT } from '@/constants/layout';
import { useLanguage } from '@/i18n';

export function MobileNav() {
    const location = useLocation();
    const { t } = useLanguage();

    return (
        <Flex
            as="nav"
            aria-label={t('nav.ariaLabel')}
            display={{ base: 'flex', lg: 'none' }}
            position="fixed"
            bottom="0"
            left="0"
            right="0"
            height={MOBILE_NAV_HEIGHT}
            // Fixed elements ignore ancestor padding, so the bar carries the
            // bottom inset itself; content-box so the inset adds to the 60px
            // instead of eating into it under the global border-box rule.
            pb="env(safe-area-inset-bottom)"
            boxSizing="content-box"
            bg="surface"
            borderTop="1px solid"
            borderColor="border"
            justifyContent="space-around"
            alignItems="stretch"
            zIndex="sticky"
            boxShadow={{ _light: "0 -2px 10px rgba(0,0,0,0.03)", _dark: "0 -2px 10px rgba(0,0,0,0.3)" }}
        >
            {NAV_ITEMS.map((item) => {
                const isActive = location.pathname === item.path;
                return (
                    <Flex
                        key={item.path}
                        asChild
                        flex="1"
                        direction="column"
                        align="center"
                        justify="center"
                        gap={1}
                        color={isActive ? 'primary' : 'muted'}
                        textDecoration="none"
                    >
                        <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
                            <Icon as={item.icon} boxSize="22px" />
                            <Text fontSize="2xs" fontWeight={isActive ? 'semibold' : 'normal'} lineHeight="1">
                                {t(item.labelKey)}
                            </Text>
                        </RouterLink>
                    </Flex>
                );
            })}
        </Flex>
    );
}
```

`zIndex="sticky"` replaces the raw `10`, and `color="primary"` replaces `pasture.500` so the active colour matches `DesktopNav`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd app && npm test -- MobileNav`
Expected: PASS, all four tests.

- [ ] **Step 7: Replace the magic numbers that clear the bar**

In `app/src/App.tsx`, change the `main` padding at line 21 — the `70px` there is a second, disagreeing copy of the bar height, and the `Footer` below it is what actually has to clear the bar, so `main` only needs ordinary spacing. **No import is added to `App.tsx`**:

```tsx
            <Box as="main" flex="1" pb={{ base: 4, lg: 7 }}>
```

In `app/src/components/layout/Footer.tsx`, replace the `pb` at line 55 and add the import:

```tsx
import { MOBILE_NAV_TOTAL_HEIGHT } from '@/constants/layout';
```

```tsx
            // The Footer is the last element in the flow, so it is what has to
            // clear the fixed bar — its height plus the safe-area inset, plus a
            // 1rem buffer.
            pb={{ base: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + 1rem)`, lg: 7 }}
```

- [ ] **Step 8: Run the full app verification**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass. `MOBILE_NAV_TOTAL_HEIGHT` is imported in both `App.tsx` and `Footer.tsx`; if `App.tsx` no longer uses it after the `pb={{ base: 4 }}` change, drop that import there rather than leaving an unused one for lint to flag.

- [ ] **Step 9: Commit**

```bash
git add app/src
git commit -m "fix(app): give the bottom nav its safe-area inset, labels and accessible names"
```

---

### Task 2: `app/` header inset and root gutters

Fixes defects 2, 7, and the `app` half of 13.

**Files:**
- Modify: `app/src/components/layout/Header.tsx:83-96` (the outer `Flex`) and `:24-35` (the language button)
- Modify: `app/src/App.tsx:11-16` (the outer `Flex`)
- Modify: `app/src/theme.ts:13-17` (the `#root` rule)

**Interfaces:**
- Consumes: nothing new.
- Produces: nothing consumed by later tasks.

**Context for the implementer — read before editing:**

1. The header is `position: sticky; top: 0`. Sticky pins to the **viewport**, so the `pt="env(safe-area-inset-top)"` on the ancestor `Flex` only offsets the header's initial position — once the page scrolls, the header sits at viewport `0` and runs under the status bar. `index.html` sets `apple-mobile-web-app-status-bar-style: black-translucent`, so in an installed PWA this is guaranteed, not theoretical. The header must own the inset.
2. Removing `paddingInline` from `#root` is safe for every route: `SignIn.tsx:62` uses `px={4}`, `AcceptTerms.tsx:90` uses `px={{ base: 4, md: 6 }}`, `LegalPage.tsx:45` and `:59` use `Container px={{ base: 4, md: 6 }}`, and the `Layout` route's `Container` at `App.tsx:25` uses `px={{ base: 4, md: 6, xl: 8 }}`. Every route outside `Layout` self-pads. Keep the `env(safe-area-inset-left/right)` padding — that is the landscape-notch guard and is still needed.
3. Do not remove the outer `Flex`'s `pb` and then also leave `Footer`'s clearance from Task 1 — Task 1 already made the `Footer` responsible for the bottom. Removing the ancestor `pb` here is what stops it double-counting.

- [ ] **Step 1: Move the top inset onto the header**

In `app/src/components/layout/Header.tsx`, change the outer `Flex` (line 83):

```tsx
        <Flex
            as="header"
            position="sticky"
            top={0}
            zIndex="sticky"
            borderBottom="1px solid"
            borderColor="border"
            bg="surface"
            px={{ base: 3, md: 6 }}
            gap={2}
            // Sticky pins to the viewport, so the top inset has to live here —
            // on an ancestor it only offsets the initial position and the
            // header slides under the status bar as soon as the page scrolls.
            pt="env(safe-area-inset-top)"
            h={{ base: "calc(60px + env(safe-area-inset-top))", md: "calc(72px + env(safe-area-inset-top))" }}
            boxSizing="content-box"
            align="center"
            justify="space-between"
        >
```

Note `h` replaces the previous `h={{ base: "60px", md: "72px" }}`, and `boxSizing="content-box"` is required for the same reason as in Task 1.

- [ ] **Step 2: Drop the now-duplicated insets from the shell**

In `app/src/App.tsx`, the outer `Flex` (line 11) loses both inset paddings — the header owns the top and the footer plus the nav bar own the bottom:

```tsx
        <Flex direction="column" minH="100dvh">
```

`minH` also changes from `100vh` to `100dvh`, which is the correct unit on mobile where browser chrome resizes the viewport.

- [ ] **Step 3: Remove the duplicated root gutter**

In `app/src/theme.ts`, replace the `#root` rule (line 13):

```ts
    "#root": {
      // Horizontal gutters belong to each route's own Container — applying
      // them here too double-padded every screen. The insets stay: they are
      // the landscape-notch guard.
      paddingLeft: "env(safe-area-inset-left)",
      paddingRight: "env(safe-area-inset-right)",
    },
```

- [ ] **Step 4: Raise the language button to a 44px target**

In `app/src/components/layout/Header.tsx`, the `LanguageSwitcher` trigger `Button` (line 24) is `size="sm"` with `px={{ base: 1, sm: 2 }}`, which lands well under the 44px minimum. Change to:

```tsx
                <Button
                    aria-label={t('header.languageLabel')}
                    size="md"
                    variant="ghost"
                    color={{ _light: "pasture.700", _dark: "pasture.400" }}
                    minH="44px"
                    px={{ base: 2, sm: 3 }}
                    fontSize={{ base: "xs", sm: "sm" }}
                    _hover={{ bgColor: { _light: "pasture.50", _dark: "pasture.900" } }}
                >
```

- [ ] **Step 5: Run the full app verification**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass. No test asserts on the removed root padding.

- [ ] **Step 6: Verify in a real browser**

Consult the `run-sator` skill first, then in a **single** shell invocation: start the stack, open `app` at a 390×844 viewport, confirm the header spans edge to edge with no double gutter and stays clear of the top when scrolled, and that the bottom bar's labels sit above the home-indicator area — then `./run down` in the same invocation.

- [ ] **Step 7: Commit**

```bash
git add app/src
git commit -m "fix(app): let the header own its top inset, stop double-padding the root"
```

---

### Task 3: Viewport zoom, viewport units, and dead CSS

Fixes defects 6 and 8, and removes the Vite template leftovers in both apps.

**Files:**
- Modify: `app/index.html:6-9`, `admin/index.html:6-9`
- Modify: `app/src/features/auth/components/ProfilePage.tsx:111`
- Modify: `app/src/main.tsx:13`
- Delete: `app/src/App.css`, `app/src/index.css`, `admin/src/App.css`, `admin/src/index.css`

**Interfaces:** none — this task neither consumes nor produces anything for other tasks.

**Context for the implementer — read before editing:** `App.css` and `index.css` are imported nowhere in either app. `app/src/main.tsx:13` holds a commented-out `// import './index.css'` and that is the only textual reference in either tree. Both files are the untouched Vite starter template (`.logo`, `.read-the-docs`, `logo-spin`). Verify with `grep -rn "App.css\|index.css" app/src admin/src` before deleting, and expect exactly that one commented line.

- [ ] **Step 1: Restore pinch zoom in both apps**

In **both** `app/index.html` and `admin/index.html`, the viewport meta currently reads:

```html
  <meta 
    name="viewport" 
    content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, interactive-widget=resizes-content, viewport-fit=cover"
  >
```

Replace with:

```html
  <meta 
    name="viewport" 
    content="width=device-width, initial-scale=1.0, interactive-widget=resizes-content, viewport-fit=cover"
  >
```

`maximum-scale=1.0` and `user-scalable=no` are dropped: together they block pinch zoom, which is a WCAG 2.2 AA 1.4.4 failure, and Android honours them. `viewport-fit=cover` and `interactive-widget=resizes-content` stay — the first is what makes the `env(safe-area-inset-*)` values non-zero, so removing it would silently undo Tasks 1 and 2.

- [ ] **Step 2: Fix the nested viewport height in `ProfilePage`**

In `app/src/features/auth/components/ProfilePage.tsx`, the outer `Box` at line 111 is `minH="100vh"` inside a shell that is already full height, which creates a second scroll region, and `100vh` is the wrong unit on mobile. Change:

```tsx
    <Box flex="1" bg="bg">
```

The `minH` is dropped entirely rather than converted — the parent already establishes the height, and `flex="1"` is what makes this fill it.

- [ ] **Step 3: Delete the dead stylesheets**

```bash
grep -rn "App.css\|index.css" app/src admin/src
rm app/src/App.css app/src/index.css admin/src/App.css admin/src/index.css
```

Expected from the grep: exactly one hit, the commented line in `app/src/main.tsx:13`.

- [ ] **Step 4: Remove the commented import**

In `app/src/main.tsx`, delete line 13 (`// import './index.css'`) entirely.

- [ ] **Step 5: Verify both apps build**

Run: `cd app && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Then: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass in both.

- [ ] **Step 6: Commit**

```bash
git add app admin
git commit -m "fix(app,admin): restore pinch zoom, drop nested 100vh and dead template CSS"
```

---

### Task 4: `admin/` bottom navigation and content padding

Fixes defects 1, 3, 5, 10, and the `admin` half of 12.

**Files:**
- Create: `admin/src/constants/layout.ts`
- Modify: `admin/src/components/layout/MobileNav.tsx` (full rewrite, currently 55 lines)
- Modify: `admin/src/App.tsx:16` and `:21-26`
- Modify: `admin/src/i18n/translations/pt.ts:22`, `en.ts`, `es.ts` (the `nav` section)
- Test: `admin/src/components/layout/MobileNav.test.tsx` (new file)

**Interfaces:**
- Consumes: `NAV_ITEMS` from `@/constants/navigation` (unchanged), `useLanguage` from `@/i18n` (unchanged).
- Produces: `MOBILE_NAV_HEIGHT: string` and `MOBILE_NAV_TOTAL_HEIGHT: string` from `@/constants/layout`, consumed by Task 5's sibling `admin/App.tsx` edit and by P3 later.

**Context for the implementer — read before editing:**

1. `admin/` has **no component tests at all** — `find admin/src/components -name "*.test.tsx"` returns nothing. This task adds the first, so there is no local convention to follow; mirror `app/src/components/layout/MobileNav.test.tsx` instead. `admin/src/test/setup.ts` already stubs `matchMedia` and loads `fake-indexeddb`, so no setup change is needed.
2. `admin/src/components/layout/MobileNav.tsx:5` filters `/profile` out of the rendered items (`MOBILE_NAV_ITEMS`) because the profile link lives in the header. Keep that filter — moving it is P4's job.
3. The breakpoint mismatch is the real defect 5: `MobileNav` renders up to `lg` but `App.tsx:25` reserves space only up to `md`, so at 768–1024px a 60px fixed bar covers the last row of every table. The `flexDirection={{ base: 'column', md: 'row' }}` at `App.tsx:16` is dead for the same reason — `Sidebar` is `lg:block`, so the `md` branch never corresponds to a visible sidebar. Both change to `lg`.
4. The same border-box and fixed-position notes from Task 1 apply verbatim here.

- [ ] **Step 1: Add the `nav.ariaLabel` key to all three dictionaries**

In `admin/src/i18n/translations/pt.ts`, inside the existing `nav` section (line 22):

```ts
  nav: {
    ariaLabel: 'Navegação principal',
    partners: 'Parceiros',
    brands: 'Marcas',
    standards: 'Padrões',
    cultivars: 'Cultivares',
    users: 'Usuários',
    profile: 'Perfil',
  },
```

In `admin/src/i18n/translations/en.ts`: `ariaLabel: 'Main navigation',`
In `admin/src/i18n/translations/es.ts`: `ariaLabel: 'Navegación principal',`

- [ ] **Step 2: Write the failing tests**

Create `admin/src/components/layout/MobileNav.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { MobileNav } from './MobileNav'
import { system } from '@/theme'

function renderNav(route: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter initialEntries={[route]}>
        <MobileNav />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('MobileNav', () => {
  it('renders every management destination and omits profile', () => {
    renderNav('/partners')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual([
      '/partners', '/brands', '/standards', '/cultivars', '/users',
    ])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderNav('/partners')
    expect(screen.getByRole('link', { name: 'Parceiros' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Marcas' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Padrões' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Usuários' })).toBeInTheDocument()
  })

  it('marks only the current route with aria-current', () => {
    renderNav('/brands')
    expect(screen.getByRole('link', { name: 'Marcas' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Parceiros' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderNav('/partners')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `cd admin && npm test -- MobileNav`
Expected: the first test PASSES; the other three FAIL — no accessible names, no `aria-current`, no landmark.

- [ ] **Step 4: Create the layout constants**

Create `admin/src/constants/layout.ts`:

```ts
// The bottom navigation bar is position: fixed, so every scroll container that
// would otherwise sit underneath it has to reserve its height by hand.
export const MOBILE_NAV_HEIGHT = "60px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const MOBILE_NAV_TOTAL_HEIGHT = `calc(${MOBILE_NAV_HEIGHT} + env(safe-area-inset-bottom))`;
```

- [ ] **Step 5: Rewrite `MobileNav`**

Replace the whole of `admin/src/components/layout/MobileNav.tsx` with:

```tsx
import { Flex, Icon, Text } from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { NAV_ITEMS } from '@/constants/navigation';
import { MOBILE_NAV_HEIGHT } from '@/constants/layout';
import { useLanguage } from '@/i18n';

const MOBILE_NAV_ITEMS = NAV_ITEMS.filter((item) => item.path !== '/profile');

export function MobileNav() {
  const location = useLocation();
  const { t } = useLanguage();

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      display={{ base: 'flex', lg: 'none' }}
      position="fixed"
      bottom="0"
      left="0"
      right="0"
      height={MOBILE_NAV_HEIGHT}
      // Fixed elements ignore ancestor padding, so the bar carries the bottom
      // inset itself; content-box so the inset adds to the 60px instead of
      // eating into it under the global border-box rule.
      pb="env(safe-area-inset-bottom)"
      boxSizing="content-box"
      bg="surface"
      borderTop="1px solid"
      borderColor="border"
      justifyContent="space-around"
      alignItems="stretch"
      zIndex="sticky"
      boxShadow={{ _light: "0 -2px 10px rgba(0,0,0,0.03)", _dark: "0 -2px 10px rgba(0,0,0,0.3)" }}
    >
      {MOBILE_NAV_ITEMS.map((item) => {
        const isActive = location.pathname === item.path;

        return (
          <Flex
            key={item.path}
            asChild
            flex="1"
            direction="column"
            align="center"
            justify="center"
            gap={1}
            color={isActive ? 'primary' : 'muted'}
            textDecoration="none"
          >
            <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
              <Icon as={item.icon} boxSize="22px" />
              <Text fontSize="2xs" fontWeight={isActive ? 'semibold' : 'normal'} lineHeight="1">
                {t(item.labelKey)}
              </Text>
            </RouterLink>
          </Flex>
        );
      })}
    </Flex>
  );
}
```

Five labelled destinations at 60px height is tight but within M3's 3–5 range; do not drop one here, the destination list is P4's decision.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd admin && npm test -- MobileNav`
Expected: PASS, all four tests.

- [ ] **Step 7: Fix the content padding breakpoint**

In `admin/src/App.tsx`, add the import and change both the dead `md` row direction (line 16) and the content padding (line 25):

```tsx
import { MOBILE_NAV_TOTAL_HEIGHT } from '@/constants/layout';
```

```tsx
            <Flex flex="1" minH={0} flexDirection={{ base: 'column', lg: 'row' }}>
```

```tsx
                <Box
                    flex="1"
                    overflow="auto"
                    p={{ base: 4, md: 8 }}
                    // The bar renders up to lg, so the clearance has to as
                    // well — at md it previously dropped to 8 and the bar
                    // covered the last row of every table.
                    pb={{ base: `calc(${MOBILE_NAV_TOTAL_HEIGHT} + 1rem)`, lg: 8 }}
                >
```

- [ ] **Step 8: Run the full admin verification**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 9: Commit**

```bash
git add admin/src
git commit -m "fix(admin): give the bottom nav its safe-area inset, labels and matching clearance"
```

---

### Task 5: `admin/` sidebar keyboard operability and header controls

Fixes defects 4, 9, and the `admin` half of 13.

**Files:**
- Modify: `admin/src/components/layout/Sidebar.tsx:33-48` (collapse state), `:106-153` (nav rows), `:162-240` (account footer)
- Modify: `admin/src/components/layout/Header.tsx:174-178` (control sizes)
- Test: `admin/src/components/layout/Sidebar.test.tsx` (new file)

**Interfaces:**
- Consumes: `NAV_ITEMS`, `useAuth`, `useImageURL`, `useLanguage`, `logout` — all unchanged.
- Produces: nothing consumed by later tasks.

**Context for the implementer — read before editing:**

1. The nav rows are `HStack ... role="button" onClick={...}` with **no `tabIndex` and no key handler**. `role="button"` on a non-focusable element is worse than nothing: it advertises a control to assistive technology that cannot be reached or activated. These are navigations, so the correct fix is a real `<a>` via `RouterLink`, not a `<button>` — that restores keyboard access, `aria-current`, middle-click, and open-in-new-tab in one move.
2. `handleNavigation` currently does two things: navigate, and collapse the sidebar on non-desktop. Once `RouterLink` performs the navigation, the `onClick` keeps **only** the collapse side effect. Do not delete it.
3. `useNavigate` is still needed after this change — `handleLogout` uses it. Do not remove the import.
4. The logout `IconButton` at line 225 is inside `{isOpen && ...}`, so a collapsed sidebar offers no way to sign out at all. It must render in both states; when collapsed it stacks under the avatar instead of sitting beside it.
5. `manualOverride` is `useState(null)` with `isOpen = manualOverride ?? isDesktop ?? false`. Persisting must not break that three-way default — a stored value is a `manualOverride`, and absence must still fall through to `isDesktop`.
6. **Collapsed rows have no accessible name either.** When `isOpen` is false the `<Text>` label is not rendered, so the row is icon-only — the same defect 3 the bottom bars had. The `RouterLink` therefore needs an explicit `aria-label` that does not depend on `isOpen`.
7. **`matchMedia` is stubbed to `matches: false` in `admin/src/test/setup.ts`**, so `useBreakpointValue({ base: false, xl: true })` resolves falsy under vitest and the sidebar renders **collapsed** by default in tests. Any test that asserts on visible labels must seed `localStorage` to force the expanded state first.

- [ ] **Step 1: Write the failing tests**

Create `admin/src/components/layout/Sidebar.test.tsx`:

```tsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Sidebar } from './Sidebar'
import { system } from '@/theme'

vi.mock('@/features/auth/context', () => ({
  useAuth: () => ({ user: { name: 'Ana Souza', email: 'ana@example.com' }, setUser: vi.fn() }),
}))
vi.mock('@/features/auth/api', () => ({ logout: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/features/images', () => ({ useImageURL: () => ({ url: null }) }))

const COLLAPSED_KEY = 'sator-admin-sidebar-collapsed'

function renderSidebar(route = '/partners') {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter initialEntries={[route]}>
        <Sidebar />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('Sidebar', () => {
  beforeEach(() => {
    window.localStorage.clear()
    // matchMedia is stubbed to matches:false in the test setup, so
    // useBreakpointValue resolves falsy and the sidebar would default to
    // collapsed. Seed the expanded state for the label assertions.
    window.localStorage.setItem(COLLAPSED_KEY, 'false')
  })

  it('renders every management destination as a keyboard-reachable link', () => {
    renderSidebar()
    const partners = screen.getByRole('link', { name: 'Parceiros' })
    expect(partners).toHaveAttribute('href', '/partners')
    expect(partners).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Usuários' })).toHaveAttribute('href', '/users')
  })

  it('reaches the first destination by keyboard alone', async () => {
    const user = userEvent.setup()
    renderSidebar()
    await user.tab()
    await user.tab()
    expect(screen.getByRole('link', { name: 'Parceiros' })).toHaveFocus()
  })

  it('keeps every destination named while collapsed', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'true')
    renderSidebar()
    // The visible label is hidden when collapsed, so the name has to come
    // from aria-label or the row is an unlabelled icon.
    expect(screen.getByRole('link', { name: 'Parceiros' })).toBeInTheDocument()
  })

  it('keeps sign out reachable while collapsed', () => {
    window.localStorage.setItem(COLLAPSED_KEY, 'true')
    renderSidebar()
    expect(screen.getByRole('button', { name: /sair|sign out/i })).toBeInTheDocument()
  })

  it('persists the collapsed state across remounts', async () => {
    const user = userEvent.setup()
    const { unmount } = renderSidebar()
    await user.click(screen.getByRole('button', { name: /recolher|collapse/i }))
    unmount()
    renderSidebar()
    expect(screen.getByRole('button', { name: /expandir|expand/i })).toBeInTheDocument()
  })
})
```

The second test tabs twice because the collapse toggle is the first focusable element in the component. The two collapsed-state tests seed `localStorage` directly rather than clicking the toggle, so they assert the rendered result rather than the toggle's behaviour — that is what the last test covers.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd admin && npm test -- Sidebar`
Expected: FAIL — `getByRole('link', ...)` finds nothing (the rows are `HStack role="button"`), sign out is absent when collapsed, and nothing is persisted.

- [ ] **Step 3: Persist the collapse state**

In `admin/src/components/layout/Sidebar.tsx`, replace the state block at line 33:

```tsx
    const SIDEBAR_COLLAPSED_KEY = "sator-admin-sidebar-collapsed";

    const isDesktop = useBreakpointValue({ base: false, xl: true });
    // A stored value is a manual override, so absence has to keep falling
    // through to the isDesktop default rather than resolving to false.
    const [manualOverride, setManualOverride] = useState<boolean | null>(() => {
        const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
        if (stored === "true") return false;
        if (stored === "false") return true;
        return null;
    });
    const isOpen = manualOverride ?? isDesktop ?? false;

    const toggle = () => {
        const next = !isOpen;
        setManualOverride(next);
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(!next));
    };
```

Declare `SIDEBAR_COLLAPSED_KEY` at module scope, above `groupedNav`, not inside the component.

- [ ] **Step 4: Make the nav rows real links**

Replace the `items.map(...)` body (lines 106–153) with:

```tsx
                                {items.map((item) => {
                                    const isActive = pathname === item.path;
                                    const Icon = item.icon;

                                    return (
                                        <HStack
                                            asChild
                                            key={item.path}
                                            gap={3}
                                            px={isOpen ? 3 : 0}
                                            py={2.5}
                                            borderRadius="lg"
                                            color={isActive ? { _light: "pasture.700", _dark: "pasture.300" } : "muted"}
                                            bg={isActive ? { _light: "pasture.50", _dark: "pasture.900" } : "transparent"}
                                            fontWeight={isActive ? "600" : "400"}
                                            fontSize="sm"
                                            transition="all 0.12s ease"
                                            justify={isOpen ? "flex-start" : "center"}
                                            textDecoration="none"
                                            _hover={{
                                                bg: isActive ? { _light: "pasture.50", _dark: "pasture.900" } : "border",
                                                color: isActive ? { _light: "pasture.700", _dark: "pasture.300" } : "text",
                                            }}
                                        >
                                            <RouterLink
                                                to={item.path}
                                                // The visible label is dropped when collapsed, so the
                                                // name has to come from here or the row is an
                                                // unlabelled icon in exactly that state.
                                                aria-label={t(item.labelKey)}
                                                aria-current={isActive ? "page" : undefined}
                                                // RouterLink handles the navigation now; this keeps
                                                // only the collapse-on-mobile side effect.
                                                onClick={() => { if (!isDesktop) setManualOverride(false); }}
                                            >
                                                <Box
                                                    color={isActive ? { _light: "pasture.600", _dark: "pasture.400" } : "muted"}
                                                    flexShrink={0}
                                                    display="flex"
                                                    transition="color 0.12s ease"
                                                >
                                                    <Icon size={18} />
                                                </Box>
                                                {isOpen && (
                                                    <Text as="span" lineHeight="1">
                                                        {t(item.labelKey)}
                                                    </Text>
                                                )}
                                            </RouterLink>
                                        </HStack>
                                    );
                                })}
```

Add `Link as RouterLink` to the `react-router-dom` import at line 9. The `cursor="pointer"`, `role="button"`, and the redundant `isOpen ? <Box>{inner}</Box> : <Box>{inner}</Box>` ternary all go away — both branches of that ternary were identical.

`handleNavigation` is now used only by the account footer; leave it in place for Step 5.

- [ ] **Step 5: Make the account row a link and free the logout button**

Replace the account footer `Box` (lines 162–240) with:

```tsx
                <Box px={isOpen ? 3 : 2} py={3}>
                    <Flex gap={2} align="center" direction={isOpen ? "row" : "column"}>
                        <HStack
                            asChild
                            flex={isOpen ? 1 : undefined}
                            minW={0}
                            gap={3}
                            px={2}
                            py={2}
                            borderRadius="lg"
                            color="muted"
                            transition="all 0.12s ease"
                            justify={isOpen ? "flex-start" : "center"}
                            textDecoration="none"
                            _hover={{ bg: "border", color: "text" }}
                        >
                            <RouterLink
                                to="/profile"
                                aria-label={t('sidebar.myProfile')}
                                onClick={() => { if (!isDesktop) setManualOverride(false); }}
                            >
                                <Flex
                                    align="center"
                                    justify="center"
                                    w={8}
                                    h={8}
                                    borderRadius="full"
                                    bg={{ _light: "green.100", _dark: "green.800" }}
                                    color={{ _light: "green.700", _dark: "green.300" }}
                                    flexShrink={0}
                                    fontWeight="700"
                                    fontSize="xs"
                                    letterSpacing="0.05em"
                                    overflow="hidden"
                                >
                                    {avatarUrl ? (
                                        <Image
                                            src={avatarUrl}
                                            alt={user?.name ?? user?.email ?? "Avatar"}
                                            w="full"
                                            h="full"
                                            objectFit="cover"
                                            borderRadius="full"
                                        />
                                    ) : user?.name ? (
                                        user.name.split(" ").slice(0, 2).map((n) => n[0]).join("").toUpperCase()
                                    ) : (
                                        <MdOutlineAccountCircle size={18} />
                                    )}
                                </Flex>

                                {isOpen && (
                                    <Box overflow="hidden" flex={1}>
                                        {user?.name && (
                                            <Text fontWeight="600" fontSize="sm" color="text" lineClamp={1}>
                                                {user.name}
                                            </Text>
                                        )}
                                        <Text fontSize="11px" color="muted" lineClamp={1}>
                                            {user?.email ?? "—"}
                                        </Text>
                                    </Box>
                                )}
                            </RouterLink>
                        </HStack>

                        {/* Rendered in both states: gating this on isOpen left a
                            collapsed sidebar with no way to sign out at all. */}
                        <IconButton
                            size="sm"
                            variant="ghost"
                            color="muted"
                            aria-label={t('sidebar.signOut')}
                            borderRadius="md"
                            flexShrink={0}
                            _hover={{ bg: { _light: "red.50", _dark: "red.900" }, color: { _light: "red.600", _dark: "red.300" } }}
                            onClick={handleLogout}
                        >
                            <MdLogout size={16} />
                        </IconButton>
                    </Flex>
                </Box>
```

The inner `user?.name ?? "—"` fallback is dropped because that `Text` only renders when `user?.name` is truthy — the fallback was unreachable.

`handleNavigation` is now unused. Delete it (lines 45–48) and remove `useNavigate`'s call only if `handleLogout` no longer needs it — it does, so keep `const navigate = useNavigate();`.

- [ ] **Step 6: Run the tests to verify they pass**

Run: `cd admin && npm test -- Sidebar`
Expected: PASS, all four tests.

- [ ] **Step 7: Raise the header controls to 44px targets**

In `admin/src/components/layout/Header.tsx`, the trailing control stack at line 174:

```tsx
            <HStack gap={{ base: 1, sm: 2 }} flexShrink={0}>
                <ColorModeButton size="md" variant="ghost" color="muted" minH="44px" minW="44px" aria-label={t('header.themeLabel')} />
                <LanguageSwitcher />
                <ProfileLink />
            </HStack>
```

In the same file, the `LanguageSwitcher` trigger `Button` (line 28) gets `size="md"` and `minH="44px"`, matching Task 2's change in `app/`. The `ProfileLink` `Flex` (line 96) grows from `boxSize="28px"` to `boxSize="36px"` with `m="4px"` so its hit area reaches 44px without the avatar itself dominating a 52px header.

- [ ] **Step 8: Run the full admin verification**

Run: `cd admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build`
Expected: all pass.

- [ ] **Step 9: Verify in a real browser**

Consult the `run-sator` skill first, then in a **single** shell invocation: start the stack, open `admin`, tab through the sidebar to confirm every destination takes focus and activates with Enter, collapse the sidebar and confirm sign-out is still present, reload and confirm the collapsed state survived, then check at an 800px-wide viewport that the last table row is not hidden behind the bottom bar — then `./run down` in the same invocation.

- [ ] **Step 10: Commit**

```bash
git add admin/src
git commit -m "fix(admin): make the sidebar keyboard-operable and keep sign out reachable when collapsed"
```

---

## Coverage check

| Defect | Task |
|---|---|
| 1 — fixed nav lacks bottom inset | 1 (`app`), 4 (`admin`) |
| 2 — sticky header inset owned by ancestor | 2 |
| 3 — nav links have no accessible name | 1 (`app`), 4 (`admin`) |
| 4 — admin sidebar keyboard-inoperable | 5 |
| 5 — admin content padding breakpoint mismatch | 4 |
| 6 — `user-scalable=no` | 3 (both apps) |
| 7 — double root gutter | 2 |
| 8 — nested `100vh` in `ProfilePage` | 3 |
| 9 — collapsed sidebar hides logout; state not persisted | 5 |
| 10 — raw `zIndex="10"` | 1 (`app`), 4 (`admin`) |
| 11 — three disagreeing nav-height magic numbers | 1 (`app`), 4 (`admin`) |
| 12 — three different active greens | 1 (`app`), 4 (`admin`) |
| 13 — sub-44px touch targets | 2 (`app`), 5 (`admin`) |
| dead `App.css` / `index.css` | 3 |
