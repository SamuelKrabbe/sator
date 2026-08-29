# P3 — Shell and adaptive navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `app/`'s two hand-rolled navigations with one M3 adaptive navigation (bar → rail → drawer) and extract the page frame into `AppShell` + `PageContainer`.

**Architecture:** `Navigation` picks a variant from the viewport width via `useNavigationVariant()` and renders exactly one of three pure presentational components. `AppShell` owns the frame — header, navigation, content column, footer — and reads the same hook so bottom clearance is applied only at widths where the fixed bar actually exists.

**Tech Stack:** React 19, TypeScript, Vite, Chakra UI 3, react-router-dom, `motion` v12, vitest + @testing-library/react.

**Spec:** `docs/superpowers/specs/2026-08-03-navigation-p3-shell-adaptive-nav-design.md`. Read §3 before starting — it records decisions that look arbitrary otherwise.

## Global Constraints

- Scope is `app/` only. Do not touch `admin/` except for the two byte-identical theme files in Task 1.
- The four files `src/theme/{tokens,semantic,springs,theme.test}.ts` are `diff`-guarded between `app/` and `admin/` by `.github/workflows/design-tokens-ci.yml`. Edit `app/`'s copy, then `cp` it to `admin/`. Never hand-edit both.
- Every user-facing string goes in all three of `src/i18n/translations/{pt,en,es}.ts`. This plan adds no new strings — `nav.ariaLabel` and the four `nav.*` labels already exist.
- Comments explain *why*, never *what*, and only where non-obvious.
- Breakpoints: bar `base`–`md`(768), rail `md`–`xl`(1280), drawer `xl`+.
- M3 metrics are fixed by spec §3.3 and are not open to adjustment during implementation: bar 80dp, rail 80dp, drawer 360dp, indicator 64×32 / 56×32 / full-row.
- Verification command for the whole app: `.claude/skills/run-sator/scripts/verify-frontend.sh app` (add `--full` for the build). Run from the repo root.
- Never commit unless the step says to. Never push.

## File Structure

**Created**
| File | Responsibility |
|---|---|
| `app/src/components/layout/AppShell.tsx` | The frame. Header / nav / content column / footer. Owns bar clearance. |
| `app/src/components/layout/AppShell.test.tsx` | Landmark uniqueness. |
| `app/src/components/layout/PageContainer.tsx` | Gutters, max width, top spacing. |
| `app/src/components/layout/Navigation.tsx` | `useNavigationVariant()` + variant selection. |
| `app/src/components/layout/Navigation.test.tsx` | Picks the bar under the jsdom `matchMedia` stub. |
| `app/src/components/layout/NavigationBar.tsx` | Pure. Fixed bottom bar, 80dp. |
| `app/src/components/layout/NavigationBar.test.tsx` | Rewrite of `MobileNav.test.tsx`. |
| `app/src/components/layout/NavigationRail.tsx` | Pure. Sticky left rail, 80dp. |
| `app/src/components/layout/NavigationRail.test.tsx` | Same four assertions. |
| `app/src/components/layout/NavigationDrawer.tsx` | Pure. Sticky left drawer, 360dp. |
| `app/src/components/layout/NavigationDrawer.test.tsx` | Same four assertions. |
| `app/src/components/layout/NavigationIndicator.tsx` | The shared `layoutId` pill. Single place the spring is wired. |

**Modified**
| File | Change |
|---|---|
| `app/src/theme/semantic.ts` → `cp` to `admin/` | `secondaryContainer`, `onSecondaryContainer` |
| `app/src/theme/theme.test.ts` → `cp` to `admin/` | assert the two new roles + their contrast |
| `app/src/constants/layout.ts` | `MOBILE_NAV_*` → `NAV_BAR_*`, 60px → 80px, add rail/drawer widths |
| `app/src/components/layout/Footer.tsx` | drop its own `pb` — `AppShell` owns clearance now |
| `app/src/components/layout/index.ts` | barrel: drop the two deleted navs, add the six new components |
| `app/src/App.tsx` | `Layout()` collapses into `AppShell` + `PageContainer` |

**Deliberately not touched:** `app/src/components/common/ScrollToTopButton.tsx`
pins itself 1.5rem above the viewport bottom, which would sit under an 80dp
bar — but `grep -rn "ScrollToTopButton" app/src` shows it has no call site at
all. It is dead code, not a live defect. Fixing an unmounted component is
busywork; deleting it belongs to P5's component sweep. Leave it.

**Deleted**
`app/src/components/layout/MobileNav.tsx`, `MobileNav.test.tsx`, `DesktopNav.tsx`.

---

### Task 1: `secondaryContainer` tokens

**Files:**
- Modify: `app/src/theme/semantic.ts` (after the `onPrimaryContainer` line, ~line 53)
- Modify: `app/src/theme/theme.test.ts` (the `exposes the M3 on* and container roles` block, ~line 76)
- Copy to: `admin/src/theme/semantic.ts`, `admin/src/theme/theme.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: colour roles `secondaryContainer` and `onSecondaryContainer`, usable as Chakra colour props (`bg="secondaryContainer"`, `color="onSecondaryContainer"`) in Tasks 3–5.

- [ ] **Step 1: Write the failing test**

In `app/src/theme/theme.test.ts`, add `'secondaryContainer', 'onSecondaryContainer',` to the role array in the `exposes the M3 on* and container roles` test, immediately after the `'primaryContainer', 'onPrimaryContainer',` line. Then add this new test directly after that block:

```ts
  it('pins the secondary container to the pasture ramp and clears AA both ways', () => {
    // M3 names the navigation indicator's fill secondaryContainer. Sator has
    // one brand hue, so it resolves to the same ramp steps as primaryContainer
    // — the same precedent success/primary already set in semantic.ts.
    const container = system.tokens.getByName('colors.secondaryContainer')
    expect(conditionsOf(container)).toEqual({
      _light: '{colors.pasture.100}',
      _dark: '{colors.pasture.800}',
    })

    const on = system.tokens.getByName('colors.onSecondaryContainer')
    expect(conditionsOf(on)).toEqual({
      _light: '{colors.pasture.900}',
      _dark: '{colors.pasture.100}',
    })

    const step = (name: string) => system.token(`colors.${name}`) as string
    expect(contrast(step('pasture.900'), step('pasture.100'))).toBeGreaterThanOrEqual(4.5)
    expect(contrast(step('pasture.100'), step('pasture.800'))).toBeGreaterThanOrEqual(4.5)
  })
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd app && npx vitest run src/theme/theme.test.ts
```

Expected: FAIL. The role-array test fails with `{ color: 'secondaryContainer' }` returned instead of `var(--chakra-colors-secondary-container)`; the new test fails on `conditionsOf(undefined)`.

- [ ] **Step 3: Add the tokens**

In `app/src/theme/semantic.ts`, directly after the `onPrimaryContainer` line:

```ts
    // M3's navigation indicator role. Identical to primaryContainer on purpose:
    // the brand has one hue, and a distinct secondary would be an invented
    // brand colour — the same reason this file skips tertiary. Separate roles
    // so either can move alone.
    secondaryContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onSecondaryContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd app && npx vitest run src/theme/theme.test.ts
```

Expected: PASS, all tests in the file.

- [ ] **Step 5: Sync the guarded copies**

```bash
cp app/src/theme/semantic.ts admin/src/theme/semantic.ts
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
diff app/src/theme/semantic.ts admin/src/theme/semantic.ts
diff app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
```

Expected: both `diff`s silent.

- [ ] **Step 6: Verify both apps**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app
.claude/skills/run-sator/scripts/verify-frontend.sh admin
```

Expected: both print `OK`.

- [ ] **Step 7: Commit**

```bash
git add app/src/theme/semantic.ts app/src/theme/theme.test.ts admin/src/theme/semantic.ts admin/src/theme/theme.test.ts
git commit -m "feat(app,admin): add M3's secondary container roles"
```

---

### Task 2: Layout constants

**Files:**
- Modify: `app/src/constants/layout.ts`
- Modify: `app/src/components/layout/MobileNav.tsx:4,20` (mechanical rename; the file is deleted in Task 3)
- Modify: `app/src/components/layout/Footer.tsx:3,58` (mechanical rename; the `pb` itself goes in Task 7)

**Interfaces:**
- Consumes: nothing.
- Produces: `NAV_BAR_HEIGHT: string`, `NAV_BAR_TOTAL_HEIGHT: string`, `NAV_RAIL_WIDTH: string`, `NAV_DRAWER_WIDTH: string`. `HEADER_HEIGHT` and `HEADER_TOTAL_HEIGHT_MD` keep their current names and values.

- [ ] **Step 1: Rewrite the constants**

Replace the first two exports in `app/src/constants/layout.ts` (`MOBILE_NAV_HEIGHT` and `MOBILE_NAV_TOTAL_HEIGHT`, with their comments) with:

```ts
// M3's navigation bar is 80dp. The bar is position: fixed, so every element
// that would otherwise sit underneath it reserves this height by hand.
export const NAV_BAR_HEIGHT = "80px";

// A fixed element is unaffected by padding on its ancestors, so the bar owns
// its own bottom inset — anything clearing the bar has to clear the inset too.
export const NAV_BAR_TOTAL_HEIGHT = `calc(${NAV_BAR_HEIGHT} + env(safe-area-inset-bottom))`;

// M3 navigation rail and standard drawer widths. Both are in-flow, so unlike
// the bar these are the whole story — no inset arithmetic.
export const NAV_RAIL_WIDTH = "80px";
export const NAV_DRAWER_WIDTH = "360px";
```

Leave `HEADER_HEIGHT` and `HEADER_TOTAL_HEIGHT_MD` untouched, but update the `HEADER_HEIGHT` comment's mention of `DesktopNav` to read: `// Shared by Header (which owns the height) and the rail/drawer (which stick`
`// right below it) so the two can't drift apart again.`

- [ ] **Step 2: Update the two call sites**

`app/src/components/layout/MobileNav.tsx` line 4 and line 20: `MOBILE_NAV_HEIGHT` → `NAV_BAR_HEIGHT`.

`app/src/components/layout/Footer.tsx` line 3 and line 58: `MOBILE_NAV_TOTAL_HEIGHT` → `NAV_BAR_TOTAL_HEIGHT`.

- [ ] **Step 3: Confirm no stale references remain**

```bash
cd app && grep -rn "MOBILE_NAV" src/
```

Expected: no output.

- [ ] **Step 4: Verify**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app
```

Expected: `OK`. The existing `MobileNav.test.tsx` still passes — it asserts links and landmarks, not height.

- [ ] **Step 5: Commit**

```bash
git add app/src/constants/layout.ts app/src/components/layout/MobileNav.tsx app/src/components/layout/Footer.tsx
git commit -m "refactor(app): rename the nav bar constants and adopt M3's 80dp height"
```

---

### Task 3: `NavigationIndicator` and `NavigationBar`

`MobileNav` is replaced rather than edited: the new component takes props instead of calling `useLocation` itself, which is what makes the other two variants testable without a router.

**Files:**
- Create: `app/src/components/layout/NavigationIndicator.tsx`
- Create: `app/src/components/layout/NavigationBar.tsx`
- Create: `app/src/components/layout/NavigationBar.test.tsx`
- Delete: `app/src/components/layout/MobileNav.tsx`, `app/src/components/layout/MobileNav.test.tsx`
- Modify: `app/src/components/layout/index.ts`
- Modify: `app/src/App.tsx` (swap `MobileNav` for `NavigationBar` — temporary, Task 7 removes it entirely)

**Interfaces:**
- Consumes: `NAV_BAR_HEIGHT` (Task 2), `secondaryContainer`/`onSecondaryContainer` (Task 1).
- Produces:
  ```ts
  interface NavigationVariantProps { items: NavItem[]; activePath: string }
  export function NavigationBar(props: NavigationVariantProps): JSX.Element
  export function NavigationIndicator(props: { borderRadius: string }): JSX.Element
  ```
  `NavigationVariantProps` is declared in `NavigationBar.tsx` and imported by the rail and drawer in Tasks 4–5. `NavItem` already exists in `@/constants/navigation`.

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/NavigationBar.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { NavigationBar } from './NavigationBar'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'

function renderBar(activePath: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <NavigationBar items={NAV_ITEMS} activePath={activePath} />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('NavigationBar', () => {
  it('renders a link for every nav item, including profile', () => {
    renderBar('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison', '/profile'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderBar('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  })

  it('marks only the active path with aria-current', () => {
    renderBar('/cultivars')
    expect(screen.getByRole('link', { name: 'Cultivares' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Calculadora' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderBar('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd app && npx vitest run src/components/layout/NavigationBar.test.tsx
```

Expected: FAIL — `Failed to resolve import "./NavigationBar"`.

- [ ] **Step 3: Write the indicator**

Create `app/src/components/layout/NavigationIndicator.tsx`:

```tsx
import { motion } from 'motion/react'
import { springs } from '@/theme/springs'

// One layoutId across all items in a variant: motion animates the pill from
// the old item to the new one instead of cross-fading two of them.
const { stiffness, damping, mass } = springs.expressive.spatial.fast

export function NavigationIndicator({ borderRadius }: { borderRadius: string }) {
  return (
    <motion.div
      layoutId="nav-indicator"
      transition={{ type: 'spring', stiffness, damping, mass }}
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius,
        background: 'var(--chakra-colors-secondary-container)',
      }}
    />
  )
}
```

- [ ] **Step 4: Write the bar**

Create `app/src/components/layout/NavigationBar.tsx`:

```tsx
import { Box, Flex, Icon, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { type NavItem } from '@/constants/navigation'
import { NAV_BAR_HEIGHT } from '@/constants/layout'
import { useLanguage } from '@/i18n'
import { NavigationIndicator } from './NavigationIndicator'

export interface NavigationVariantProps {
  items: NavItem[]
  activePath: string
}

export function NavigationBar({ items, activePath }: NavigationVariantProps) {
  const { t } = useLanguage()

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      position="fixed"
      bottom="0"
      left="0"
      right="0"
      height={NAV_BAR_HEIGHT}
      // Fixed elements ignore ancestor padding, so the bar carries the bottom
      // inset itself; content-box so the inset adds to the 80px instead of
      // eating into it under the global border-box rule.
      pb="env(safe-area-inset-bottom)"
      boxSizing="content-box"
      bg="surfaceContainer"
      borderTop="1px solid"
      borderColor="border"
      justifyContent="space-around"
      alignItems="center"
      zIndex="sticky"
    >
      {items.map((item) => {
        const isActive = activePath === item.path
        return (
          <Flex
            key={item.path}
            asChild
            flex="1"
            direction="column"
            align="center"
            justify="center"
            gap={1}
            height="100%"
            textDecoration="none"
            color={isActive ? 'onSecondaryContainer' : 'muted'}
          >
            <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
              <Box position="relative" width="64px" height="32px" display="flex" alignItems="center" justifyContent="center">
                {isActive && <NavigationIndicator borderRadius="16px" />}
                <Icon as={item.icon} boxSize="24px" position="relative" />
              </Box>
              <Text textStyle="label" fontWeight={isActive ? 'label' : 'normal'} lineHeight="1">
                {t(item.labelKey)}
              </Text>
            </RouterLink>
          </Flex>
        )
      })}
    </Flex>
  )
}
```

- [ ] **Step 5: Run the test to verify it passes**

```bash
cd app && npx vitest run src/components/layout/NavigationBar.test.tsx
```

Expected: PASS, 4 tests.

- [ ] **Step 6: Delete `MobileNav` and rewire**

```bash
rm app/src/components/layout/MobileNav.tsx app/src/components/layout/MobileNav.test.tsx
```

In `app/src/components/layout/index.ts`, replace `export * from './MobileNav';` with `export * from './NavigationBar';` and add `export * from './NavigationIndicator';`.

In `app/src/App.tsx`: change the import to `NavigationBar`, and replace `<MobileNav />` with:

```tsx
<NavigationBar items={NAV_ITEMS} activePath={location.pathname} />
```

`Layout()` has no `location` yet — add `const location = useLocation()` as its first line (`useLocation` is already imported in this file) and `import { NAV_ITEMS } from "@/constants/navigation"`. This wiring is temporary; Task 7 deletes it.

Add `display={{ base: 'flex', lg: 'none' }}` to the bar's usage? **No** — do not. The bar renders unconditionally for this one task; Task 6's `Navigation` is what gates it. The interim state shows the bar at all widths, which is expected and is why Task 7 follows immediately.

- [ ] **Step 7: Verify**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app
```

Expected: `OK`.

- [ ] **Step 8: Commit**

```bash
git add -A app/src/components/layout app/src/App.tsx
git commit -m "feat(app): replace MobileNav with an M3 navigation bar"
```

---

### Task 4: `NavigationRail`

**Files:**
- Create: `app/src/components/layout/NavigationRail.tsx`
- Create: `app/src/components/layout/NavigationRail.test.tsx`
- Modify: `app/src/components/layout/index.ts`

**Interfaces:**
- Consumes: `NavigationVariantProps` from `./NavigationBar`, `NavigationIndicator` from `./NavigationIndicator`, `NAV_RAIL_WIDTH` and `HEADER_TOTAL_HEIGHT_MD` from `@/constants/layout`.
- Produces: `export function NavigationRail(props: NavigationVariantProps): JSX.Element`

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/NavigationRail.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { NavigationRail } from './NavigationRail'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'

function renderRail(activePath: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <NavigationRail items={NAV_ITEMS} activePath={activePath} />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('NavigationRail', () => {
  it('renders a link for every nav item', () => {
    renderRail('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison', '/profile'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderRail('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  })

  it('marks only the active path with aria-current', () => {
    renderRail('/comparison')
    expect(screen.getByRole('link', { name: 'Comparação' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Perfil' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderRail('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd app && npx vitest run src/components/layout/NavigationRail.test.tsx
```

Expected: FAIL — `Failed to resolve import "./NavigationRail"`.

- [ ] **Step 3: Write the rail**

Create `app/src/components/layout/NavigationRail.tsx`:

```tsx
import { Box, Flex, Icon, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NAV_RAIL_WIDTH, HEADER_TOTAL_HEIGHT_MD } from '@/constants/layout'
import { NavigationIndicator } from './NavigationIndicator'
import { type NavigationVariantProps } from './NavigationBar'

export function NavigationRail({ items, activePath }: NavigationVariantProps) {
  const { t } = useLanguage()

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      direction="column"
      align="center"
      gap={3}
      pt={4}
      flexShrink={0}
      width={NAV_RAIL_WIDTH}
      position="sticky"
      top={HEADER_TOTAL_HEIGHT_MD}
      height={`calc(100dvh - ${HEADER_TOTAL_HEIGHT_MD})`}
      // Four items never overflow, but a fifth is one commit away and the
      // scroll container costs nothing.
      overflowY="auto"
      bg="surfaceContainer"
      borderInlineEnd="1px solid"
      borderColor="border"
    >
      {items.map((item) => {
        const isActive = activePath === item.path
        return (
          <Flex
            key={item.path}
            asChild
            direction="column"
            align="center"
            gap={1}
            width="100%"
            textDecoration="none"
            color={isActive ? 'onSecondaryContainer' : 'muted'}
          >
            <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
              <Box position="relative" width="56px" height="32px" display="flex" alignItems="center" justifyContent="center">
                {isActive && <NavigationIndicator borderRadius="16px" />}
                <Icon as={item.icon} boxSize="24px" position="relative" />
              </Box>
              <Text textStyle="label" fontWeight={isActive ? 'label' : 'normal'} lineHeight="1">
                {t(item.labelKey)}
              </Text>
            </RouterLink>
          </Flex>
        )
      })}
    </Flex>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd app && npx vitest run src/components/layout/NavigationRail.test.tsx
```

Expected: PASS, 4 tests.

- [ ] **Step 5: Export it**

Add `export * from './NavigationRail';` to `app/src/components/layout/index.ts`.

- [ ] **Step 6: Verify**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app
```

Expected: `OK`.

- [ ] **Step 7: Commit**

```bash
git add app/src/components/layout/NavigationRail.tsx app/src/components/layout/NavigationRail.test.tsx app/src/components/layout/index.ts
git commit -m "feat(app): add the M3 navigation rail"
```

---

### Task 5: `NavigationDrawer`

**Files:**
- Create: `app/src/components/layout/NavigationDrawer.tsx`
- Create: `app/src/components/layout/NavigationDrawer.test.tsx`
- Modify: `app/src/components/layout/index.ts`

**Interfaces:**
- Consumes: `NavigationVariantProps` from `./NavigationBar`, `NavigationIndicator`, `NAV_DRAWER_WIDTH` and `HEADER_TOTAL_HEIGHT_MD`.
- Produces: `export function NavigationDrawer(props: NavigationVariantProps): JSX.Element`

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/NavigationDrawer.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { NavigationDrawer } from './NavigationDrawer'
import { NAV_ITEMS } from '@/constants/navigation'
import { system } from '@/theme'

function renderDrawer(activePath: string) {
  return render(
    <ChakraProvider value={system}>
      <MemoryRouter>
        <NavigationDrawer items={NAV_ITEMS} activePath={activePath} />
      </MemoryRouter>
    </ChakraProvider>,
  )
}

describe('NavigationDrawer', () => {
  it('renders a link for every nav item', () => {
    renderDrawer('/')
    const links = screen.getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/', '/cultivars', '/comparison', '/profile'])
  })

  it('gives every link an accessible name from the dictionary', () => {
    renderDrawer('/')
    expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cultivares' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Comparação' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Perfil' })).toBeInTheDocument()
  })

  it('marks only the active path with aria-current', () => {
    renderDrawer('/profile')
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Calculadora' })).not.toHaveAttribute('aria-current')
  })

  it('labels the navigation landmark', () => {
    renderDrawer('/')
    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd app && npx vitest run src/components/layout/NavigationDrawer.test.tsx
```

Expected: FAIL — `Failed to resolve import "./NavigationDrawer"`.

- [ ] **Step 3: Write the drawer**

Create `app/src/components/layout/NavigationDrawer.tsx`:

```tsx
import { Box, Flex, Icon, Text } from '@chakra-ui/react'
import { Link as RouterLink } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import { NAV_DRAWER_WIDTH, HEADER_TOTAL_HEIGHT_MD } from '@/constants/layout'
import { NavigationIndicator } from './NavigationIndicator'
import { type NavigationVariantProps } from './NavigationBar'

export function NavigationDrawer({ items, activePath }: NavigationVariantProps) {
  const { t } = useLanguage()

  return (
    <Flex
      as="nav"
      aria-label={t('nav.ariaLabel')}
      direction="column"
      gap={1}
      p={3}
      flexShrink={0}
      width={NAV_DRAWER_WIDTH}
      position="sticky"
      top={HEADER_TOTAL_HEIGHT_MD}
      height={`calc(100dvh - ${HEADER_TOTAL_HEIGHT_MD})`}
      overflowY="auto"
      bg="surfaceContainer"
      borderInlineEnd="1px solid"
      borderColor="border"
    >
      {items.map((item) => {
        const isActive = activePath === item.path
        return (
          <Box key={item.path} position="relative" height="56px" flexShrink={0}>
            {isActive && <NavigationIndicator borderRadius="28px" />}
            <Flex
              asChild
              align="center"
              gap={3}
              height="100%"
              px={6}
              position="relative"
              textDecoration="none"
              color={isActive ? 'onSecondaryContainer' : 'muted'}
            >
              <RouterLink to={item.path} aria-current={isActive ? 'page' : undefined}>
                <Icon as={item.icon} boxSize="24px" />
                <Text textStyle="bodySm" fontWeight={isActive ? 'label' : 'normal'}>
                  {t(item.labelKey)}
                </Text>
              </RouterLink>
            </Flex>
          </Box>
        )
      })}
    </Flex>
  )
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd app && npx vitest run src/components/layout/NavigationDrawer.test.tsx
```

Expected: PASS, 4 tests.

- [ ] **Step 5: Export it**

Add `export * from './NavigationDrawer';` to `app/src/components/layout/index.ts`.

- [ ] **Step 6: Verify**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app
```

Expected: `OK`.

- [ ] **Step 7: Commit**

```bash
git add app/src/components/layout/NavigationDrawer.tsx app/src/components/layout/NavigationDrawer.test.tsx app/src/components/layout/index.ts
git commit -m "feat(app): add the M3 standard navigation drawer"
```

---

### Task 6: `Navigation` and `useNavigationVariant`

**Files:**
- Create: `app/src/components/layout/Navigation.tsx`
- Create: `app/src/components/layout/Navigation.test.tsx`
- Modify: `app/src/components/layout/index.ts`

**Interfaces:**
- Consumes: all three variants, `NAV_ITEMS`, `useLocation`.
- Produces:
  ```ts
  export type NavigationVariant = 'bar' | 'rail' | 'drawer'
  export function useNavigationVariant(): NavigationVariant
  export function Navigation(): JSX.Element
  ```
  `useNavigationVariant` is what Task 7's `AppShell` and `ScrollToTopButton` read to decide bottom clearance.

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/Navigation.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { Navigation } from './Navigation'
import { system } from '@/theme'

describe('Navigation', () => {
  // src/test/setup.ts stubs matchMedia to matches:false, so
  // useBreakpointValue resolves to the base entry — the bar. This asserts the
  // selection is real: exactly one nav landmark, never three hidden by CSS.
  it('renders exactly one navigation landmark', () => {
    render(
      <ChakraProvider value={system}>
        <MemoryRouter initialEntries={['/cultivars']}>
          <Navigation />
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.getByRole('link', { name: 'Cultivares' })).toHaveAttribute('aria-current', 'page')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd app && npx vitest run src/components/layout/Navigation.test.tsx
```

Expected: FAIL — `Failed to resolve import "./Navigation"`.

- [ ] **Step 3: Write the component**

Create `app/src/components/layout/Navigation.tsx`:

```tsx
import { useBreakpointValue } from '@chakra-ui/react'
import { useLocation } from 'react-router-dom'
import { NAV_ITEMS } from '@/constants/navigation'
import { NavigationBar } from './NavigationBar'
import { NavigationRail } from './NavigationRail'
import { NavigationDrawer } from './NavigationDrawer'

export type NavigationVariant = 'bar' | 'rail' | 'drawer'

// Selected in JS rather than by CSS display toggling: under CSS all three
// variants sit in the DOM, jsdom applies no media queries, and a test would
// match every link three times and pass at every viewport.
export function useNavigationVariant(): NavigationVariant {
  return useBreakpointValue<NavigationVariant>({ base: 'bar', md: 'rail', xl: 'drawer' }) ?? 'bar'
}

export function Navigation() {
  const variant = useNavigationVariant()
  const { pathname } = useLocation()

  if (variant === 'drawer') return <NavigationDrawer items={NAV_ITEMS} activePath={pathname} />
  if (variant === 'rail') return <NavigationRail items={NAV_ITEMS} activePath={pathname} />
  return <NavigationBar items={NAV_ITEMS} activePath={pathname} />
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
cd app && npx vitest run src/components/layout/Navigation.test.tsx
```

Expected: PASS, 1 test.

- [ ] **Step 5: Export it**

Add `export * from './Navigation';` to `app/src/components/layout/index.ts`.

- [ ] **Step 6: Verify**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app
```

Expected: `OK`.

- [ ] **Step 7: Commit**

```bash
git add app/src/components/layout/Navigation.tsx app/src/components/layout/Navigation.test.tsx app/src/components/layout/index.ts
git commit -m "feat(app): select the navigation variant by breakpoint"
```

---

### Task 7: `AppShell`, `PageContainer`, and the `DesktopNav` deletion

This is the task that changes what the user sees. Everything before it was additive.

**Files:**
- Create: `app/src/components/layout/AppShell.tsx`
- Create: `app/src/components/layout/AppShell.test.tsx`
- Create: `app/src/components/layout/PageContainer.tsx`
- Delete: `app/src/components/layout/DesktopNav.tsx`
- Modify: `app/src/components/layout/index.ts`
- Modify: `app/src/components/layout/Footer.tsx` (drop its `pb`)
- Modify: `app/src/App.tsx`

**Interfaces:**
- Consumes: `Navigation`, `useNavigationVariant` (Task 6), `Header`, `Footer`, `NAV_BAR_TOTAL_HEIGHT` (Task 2).
- Produces: `export function AppShell(props: { children: ReactNode }): JSX.Element` and `export function PageContainer(props: { children: ReactNode }): JSX.Element`.

- [ ] **Step 1: Write the failing test**

Create `app/src/components/layout/AppShell.test.tsx`:

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChakraProvider } from '@chakra-ui/react'
import { AppShell } from './AppShell'
import { LanguageProvider } from '@/i18n'
import { EventsProvider } from '@/features/events'
import { AuthProvider } from '@/features/auth'
import { FeedbackSyncProvider } from '@/features/feedback'
import { system } from '@/theme'

describe('AppShell', () => {
  it('renders each landmark exactly once', () => {
    // Header pulls in FeedbackDialog and Footer calls usePartners, which calls
    // useEvents — so the real providers have to be here. Stubbing either one
    // would make this test prove nothing about composition.
    render(
      <ChakraProvider value={system}>
        <MemoryRouter>
          <LanguageProvider>
            <EventsProvider>
              <AuthProvider>
                <FeedbackSyncProvider>
                  <AppShell>
                    <p>route content</p>
                  </AppShell>
                </FeedbackSyncProvider>
              </AuthProvider>
            </EventsProvider>
          </LanguageProvider>
        </MemoryRouter>
      </ChakraProvider>,
    )
    expect(screen.getAllByRole('banner')).toHaveLength(1)
    expect(screen.getAllByRole('navigation')).toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1)
    expect(screen.getByText('route content')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
cd app && npx vitest run src/components/layout/AppShell.test.tsx
```

Expected: FAIL — `Failed to resolve import "./AppShell"`.

The provider stack above is copied from `app/src/main.tsx`. If a provider turns out to be missing or superfluous, adjust against that file — it is the source of truth. Do not stub `Header` or `Footer` to avoid the providers; the point of this test is that the real ones compose.

- [ ] **Step 3: Write `PageContainer`**

Create `app/src/components/layout/PageContainer.tsx`:

```tsx
import { Container } from '@chakra-ui/react'
import { type ReactNode } from 'react'

// Gutters, max width and top spacing only. Bottom clearance for the fixed
// navigation bar lives on AppShell's content column, because Footer renders
// below main and padding main alone would leave the footer under the bar.
export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <Container maxW="8xl" marginInline="auto" px={{ base: 4, md: 6, xl: 8 }} pt={4}>
      {children}
    </Container>
  )
}
```

- [ ] **Step 4: Write `AppShell`**

Create `app/src/components/layout/AppShell.tsx`:

```tsx
import { Box, Flex } from '@chakra-ui/react'
import { type ReactNode } from 'react'
import { NAV_BAR_TOTAL_HEIGHT } from '@/constants/layout'
import { Header } from './Header'
import { Footer } from './Footer'
import { Navigation, useNavigationVariant } from './Navigation'

export function AppShell({ children }: { children: ReactNode }) {
  const variant = useNavigationVariant()

  return (
    <Flex direction="column" minH="100dvh">
      <Header />

      <Flex flex="1" minH={0}>
        <Navigation />

        <Flex
          direction="column"
          flex="1"
          // Without minW a wide table or a long unbroken string pushes this
          // flex item past the viewport instead of scrolling inside it.
          minW={0}
          // Only the bar is fixed, so only the bar needs clearing. The rail
          // and drawer are in flow.
          pb={variant === 'bar' ? `calc(${NAV_BAR_TOTAL_HEIGHT} + 1rem)` : 7}
        >
          <Box as="main" flex="1">
            {children}
          </Box>
          <Footer />
        </Flex>
      </Flex>
    </Flex>
  )
}
```

- [ ] **Step 5: Run the test to verify it passes**

```bash
cd app && npx vitest run src/components/layout/AppShell.test.tsx
```

Expected: PASS, 1 test.

- [ ] **Step 6: Drop `Footer`'s own bottom padding**

In `app/src/components/layout/Footer.tsx`, delete the `NAV_BAR_TOTAL_HEIGHT` import (line 3) and replace the `pb={{ base: \`calc(${NAV_BAR_TOTAL_HEIGHT} + 1rem)\`, lg: 7 }}` prop (line 58) with `pb={7}`. `AppShell` now owns the clearance, and the old value was keyed to `lg` — a breakpoint the bar no longer reaches.

- [ ] **Step 7: Collapse `Layout()` in `App.tsx`**

Replace the whole `Layout` function in `app/src/App.tsx` with:

```tsx
function Layout() {
    return (
        <AppShell>
            <PageContainer>
                <Routes>
                    <Route path="/" element={<SPVCalculator />} />
                    <Route path="/cultivars" element={<CultivarList />} />
                    <Route path="/comparison" element={<ComparisonPage />} />
                    <Route path="/profile" element={<ProfilePage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </PageContainer>
        </AppShell>
    );
}
```

Update the layout import to `import { AppShell, PageContainer } from "@/components/layout"`. Remove the now-unused `Box`, `Container`, `Flex`, `NAV_ITEMS` and `useLocation` imports **only if** nothing else in the file uses them — `useLocation` is still used by `App()` itself, so it stays.

- [ ] **Step 8: Delete `DesktopNav`**

```bash
rm app/src/components/layout/DesktopNav.tsx
```

Remove `export * from './DesktopNav';` from `app/src/components/layout/index.ts`. Then add `export * from './AppShell';` and `export * from './PageContainer';`.

- [ ] **Step 9: Confirm nothing references the deleted files**

```bash
cd app && grep -rn "DesktopNav\|MobileNav" src/
```

Expected: no output.

- [ ] **Step 10: Full verification**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
```

Expected: all vitest files pass, `tsc -b --noEmit` clean, eslint clean, `npm run build` succeeds.

- [ ] **Step 11: Commit**

```bash
git add -A app/src
git commit -m "feat(app): adopt an adaptive shell and delete DesktopNav"
```

---

### Task 8: Browser verification

jsdom proves none of the layout. This repo already has a bug on record (§9a of the visual-direction spec) where a jsdom test declared an interaction fixed while Firefox still failed. **The phase is not complete until this task passes.**

**Files:** none modified unless a defect is found. If one is, fix it, re-run Task 7 Step 10, and amend the commit.

**Interfaces:** none.

- [ ] **Step 1: Read the browser skill**

Read `~/.claude/skills/playwright-firefox/SKILL.md`. This machine has no Chrome; Firefox only, and `npx playwright` is mangled by the rtk hook. The skill has the working invocation.

- [ ] **Step 2: Start the stack and take the three screenshots in one call**

Background processes do not survive between Bash calls in this sandbox. Chain start, screenshot and teardown in a single invocation using `.claude/skills/run-sator/scripts/with-stack.sh`, or run `npm run dev` in `app/` alone if the login wall blocks you — layout checks do not need the API.

Capture, all against `http://localhost:5173/`:

| Width | Expected variant |
|---|---|
| 360 | bottom bar, 80dp, indicator pill under the active icon |
| 900 | left rail, 80dp, no bottom bar anywhere |
| 1440 | left drawer, 360dp, full-row indicator |

- [ ] **Step 3: Check each screenshot against the expectation**

For each: correct variant, exactly one active indicator, indicator visibly distinct from the `surfaceContainer` background, all four labels legible and not truncated. Portuguese labels are the longest — `Comparação` is the one that will truncate first in an 80dp rail if anything does.

- [ ] **Step 4: Re-check the calculator at 360px**

The bar grew 60px → 80px and `d34bde2` fixed a 360px overflow on this exact screen. Confirm at 360px: no horizontal overflow, the `Calcular resultados` button and the `Limpar` button below it are both fully visible above the bar, and nothing is occluded.

- [ ] **Step 5: Check dark mode at one width**

At 1440px, toggle to dark mode. Confirm the drawer's `surfaceContainer` reads as a distinct surface from `bg`, and the indicator (`pasture.800`) is visible against it.

- [ ] **Step 6: Tear the stack down**

```bash
./run down
```

Required even if the earlier steps failed — a leaked API process squats port 8080 and breaks the next `./run up`.

- [ ] **Step 7: Record the result**

Append a short verification note to `docs/superpowers/specs/2026-08-03-navigation-p3-shell-adaptive-nav-design.md` under a new `## 12. Verification` heading: the three widths checked, dark mode checked, calculator re-checked, and any defect found and fixed. Commit:

```bash
git add docs/superpowers/specs/2026-08-03-navigation-p3-shell-adaptive-nav-design.md
git commit -m "docs: record P3's browser verification"
```

---

## Notes for whoever runs this

- Tasks 3–6 leave the app in a visibly wrong intermediate state (the bar shows at every width). That is expected and Task 7 resolves it. Do not "fix" it early by adding a `display` prop — that reintroduces exactly the CSS-toggling approach spec §3.5 rejects.
- If `useBreakpointValue` produces a visible flash of the bar at desktop widths on first paint, that is the accepted trade-off recorded in spec §9. Do not switch approaches over it.
- `NAV_ITEMS` still contains `/profile`. P4 removes it along with the route. Leave it.
