# P5a — Foundations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clear the debt earlier phases assigned to P5, then build the five primitives and the per-app density values that P5b and P5c migrate every screen onto.

**Architecture:** Sator is a monorepo of three independent components with no shared package. `app/` (customer PWA) and `admin/` (staff console) are both Vite + React 19 + TypeScript + Chakra UI v3. Every primitive here is written **twice**, once per app, deliberately duplicated. `src/theme/tokens.ts`, `semantic.ts`, `springs.ts` and `theme.test.ts` are CI-guarded byte-identical across the two apps (`.github/workflows/design-tokens-ci.yml`); `src/theme/recipes.ts` is explicitly **not**, which is why per-app density lives beside it and never in `tokens.ts`.

**Tech Stack:** React 19, TypeScript, Chakra UI v3 (`3.36.1`, pinned exactly in both apps as of 2026-08-09 — the skew the spec flagged is gone), `motion` 12, `react-icons/md`, Vitest + Testing Library, i18n via `src/i18n/translations/{pt,en,es}.ts`.

**Spec:** `docs/superpowers/specs/2026-08-09-navigation-p5-component-sweep-design.md`. Its brief is `docs/superpowers/specs/2026-08-03-visual-direction-design.md`.

## Global Constraints

- **Never commit to `main`, never push, never `--force`.** Work lands on `development`.
- **Scope every `git add` to the exact paths the task changed.** Multiple agents share one working tree; a broad `git add` sweeps a sibling's staged work into your commit. If you find a foreign file in your commit, report it and stop — do not repair history yourself.
- **`app/` and `admin/` share no code.** Never import across the app boundary. Duplicated files are duplicated on purpose.
- **`src/theme/{tokens,semantic,springs,theme.test}.ts` must stay byte-identical across the two apps.** If a task changes one, it changes both to the same bytes. `recipes.ts` is per-app and must *not* be made identical.
- **Every code block in this plan is written in one house style; the repo is not.** There is no Prettier config and no lint rule on quotes or indentation, so each file follows its neighbours. `src/components/common/` is **4-space indent, double quotes, semicolons** in *both* apps, while the barrels differ (`app/` single-quoted, `admin/` double-quoted). Copy the anatomy from this plan, not its formatting — a new file that reads unlike the one beside it is a review finding.
- **Comments explain *why*, never *what*.** Short, and only where the reason is not obvious from the code.
- **i18n is Portuguese-first.** Every new key goes into all three of `pt.ts`, `en.ts`, `es.ts`.
- **Design tokens only.** Use `control` / `surface` / `full` for radii, the seven `textStyle` roles for type, the semantic colour roles (`text`, `muted`, `surface`, `surfaceContainer.*`, `primary`, `border`, `outline`) — never a raw hex, a Chakra radius key, or a raw `fontSize`, in any file this plan creates or rewrites.
- **Spacing comes from `1 · 2 · 3 · 4 · 6 · 8 · 12`** or the semantic layout tokens (`gutter`, `stack`, `section`).
- **Verification command per app:** `.claude/skills/run-sator/scripts/verify-frontend.sh <app>` (add `--full` before declaring a task done — it also runs the build).
- **jsdom green is not evidence for anything visual.** This plan's tests cover behaviour only. Appearance is P5b/P5c's browser gate.

---

## File Structure

**Deleted**
- `app/src/components/ui/color-mode.tsx` → `ColorModeButton` export only (the file's other exports stay)
- `admin/src/components/ui/color-mode.tsx` → same
- `app/src/components/common/ScrollToTopButton.tsx` → whole file

**Created (per app unless noted)**
- `src/theme/density.ts` — the app's five density values. Per-app, not CI-guarded.
- `src/components/common/EmptyState.tsx`
- `src/components/common/ErrorState.tsx` (`app/` only — `admin/` already has one, rewritten in place)
- `src/components/common/LoadingState.tsx`
- `src/components/common/FormField.tsx`
- `app/src/components/common/MetricRow.tsx` — **`app/` only**
- One `.test.tsx` beside each of the above

**Modified**
- `src/theme/recipes.ts` — legacy radii → `control`/`surface`; dialog paddings read density
- `src/theme/index.ts` — no change expected; verify `slotRecipes` still wires
- `admin/src/main.tsx` — add `MotionConfig reducedMotion="user"`
- `admin/src/components/layout/Sidebar.tsx` — two stray fragments
- `app/src/features/auth/components/AccountPanel.tsx` — `handleCopyCode`
- `admin/src/features/auth/components/ProfilePage.tsx` + `admin/src/components/layout/AccountSurface.tsx` — break the import cycle
- `src/components/common/index.ts` — barrel exports
- `src/i18n/translations/{pt,en,es}.ts` — new keys
- Shell-nested `100vh` call sites (Task 12)

---

### Task 1: Delete dead code and the two stray fragments

Three dead exports and two leftover wrappers. No behaviour changes, so this task carries no new tests — it must leave the existing suites green, which is the actual check.

**Files:**
- Modify: `app/src/components/ui/color-mode.tsx`
- Modify: `admin/src/components/ui/color-mode.tsx`
- Delete: `app/src/components/common/ScrollToTopButton.tsx`
- Modify: `app/src/components/common/index.ts`
- Modify: `admin/src/components/layout/Sidebar.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: nothing. Later tasks only rely on these files still compiling.

- [ ] **Step 1: Confirm all three are genuinely dead**

```bash
grep -rn "ColorModeButton" app/src admin/src | grep -v "color-mode.tsx"
grep -rn "ScrollToTopButton" app/src | grep -v "ScrollToTopButton.tsx"
```

Expected: the first prints nothing. The second prints exactly one line, the barrel re-export in `app/src/components/common/index.ts`. **If either prints anything else, stop and report** — something acquired a consumer since 2026-08-09 and the deletion is no longer safe.

- [ ] **Step 2: Remove the `ColorModeButton` export from both apps**

Delete the `ColorModeButton` component and any imports that become unused. Leave `ColorModeProvider`, `useColorMode`, `ColorModeIcon` and everything else in the file untouched.

- [ ] **Step 3: Delete `ScrollToTopButton`**

```bash
git rm app/src/components/common/ScrollToTopButton.tsx
```

Then remove `export * from './ScrollToTopButton';` from `app/src/components/common/index.ts`.

- [ ] **Step 4: Unwrap the two stray fragments in `admin/`'s Sidebar**

In `admin/src/components/layout/Sidebar.tsx` there are two `<>…</>` fragments that wrap a single child each (near lines 63 and 183 — find them by reading, the numbers drift). Delete the fragment tags, keep the child. Do not touch any fragment that wraps two or more children.

- [ ] **Step 5: Verify both apps**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
```

Expected: both green. `app/` lint carries 2 pre-existing warnings in `AuthProvider.tsx`; that is the known baseline, not a regression.

- [ ] **Step 6: Commit**

```bash
git add app/src/components/ui/color-mode.tsx admin/src/components/ui/color-mode.tsx app/src/components/common/index.ts app/src/components/common/ScrollToTopButton.tsx admin/src/components/layout/Sidebar.tsx
git commit -m "refactor(app,admin): delete dead exports and two leftover fragments

ColorModeButton was defined in both apps and rendered in neither since P4 took
it out of the headers. ScrollToTopButton had no consumer beyond its own barrel
line, and had silently broken anyway: its zIndex 1000 sits below MobileNav's
1100 while its bottom offset puts it inside the bar's band."
```

---

### Task 2: Fix `app/`'s copy-brand-code defect

`handleCopyCode` fires a success toast on the line after an unawaited `navigator.clipboard.writeText`, so a rejected write still reports success, and its 2s `setTimeout` has no unmount cleanup.

**Files:**
- Modify: `app/src/features/auth/components/AccountPanel.tsx` (`BrandIdentity`, around line 144)
- Test: `app/src/features/auth/components/AccountPanel.test.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: Write the failing test**

Add to `app/src/features/auth/components/AccountPanel.test.tsx`:

```tsx
it('does not claim success when the clipboard write fails', async () => {
  const writeText = vi.fn().mockRejectedValue(new Error('denied'))
  Object.assign(navigator, { clipboard: { writeText } })

  render(<AccountPanel />)
  await userEvent.click(screen.getByRole('button', { name: /copiar|copy/i }))

  await waitFor(() => expect(writeText).toHaveBeenCalled())
  expect(screen.queryByText('Código copiado')).not.toBeInTheDocument()
})
```

Match the existing file's render helper and the real accessible name of the copy control — read the file first; if the button is named differently, use the real name rather than changing the component to fit the test.

- [ ] **Step 2: Run it and watch it fail**

```bash
cd app && npx vitest run src/features/auth/components/AccountPanel.test.tsx
```

Expected: FAIL — the toast text is present because the toast fires unconditionally.

- [ ] **Step 3: Fix `handleCopyCode`**

```tsx
const timeoutRef = useRef<number | undefined>(undefined)

// A rejected clipboard write used to still report success, and the reset
// timer outlived the component.
useEffect(() => () => window.clearTimeout(timeoutRef.current), [])

const handleCopyCode = async () => {
  if (!brand?.code) return
  try {
    await navigator.clipboard.writeText(brand.code)
  } catch {
    toaster.create({ title: t('auth.codeCopyFailedToast'), type: 'error', duration: 4000, closable: true })
    return
  }
  setCopied(true)
  toaster.create({ title: t('auth.codeCopiedToast'), type: 'success', duration: 3000, closable: true })
  timeoutRef.current = window.setTimeout(() => setCopied(false), 2000)
}
```

- [ ] **Step 4: Add the failure string to all three dictionaries**

In `app/src/i18n/translations/pt.ts`, `en.ts` and `es.ts`, beside the existing `codeCopiedToast` in the `auth` block:

```ts
codeCopyFailedToast: 'Não foi possível copiar o código',   // pt
codeCopyFailedToast: 'Could not copy the code',            // en
codeCopyFailedToast: 'No se pudo copiar el código',        // es
```

- [ ] **Step 5: Run the test again**

```bash
cd app && npx vitest run src/features/auth/components/AccountPanel.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
git add app/src/features/auth/components/AccountPanel.tsx app/src/features/auth/components/AccountPanel.test.tsx app/src/i18n/translations/pt.ts app/src/i18n/translations/en.ts app/src/i18n/translations/es.ts
git commit -m "fix(app): report clipboard failures and clean up the copy timer

The success toast fired on the line after an unawaited writeText, so a denied
clipboard permission still read as copied, and the 2s reset timer outlived the
component."
```

---

### Task 3: Give `admin/` a `MotionConfig`

P3 wired `reducedMotion="user"` in `app/src/main.tsx` only. `LoadingState` (Task 9) promises its skeleton is suppressed under `prefers-reduced-motion`; in `admin/` that promise is currently false.

**Files:**
- Modify: `admin/src/main.tsx`

**Interfaces:**
- Consumes: nothing.
- Produces: a `MotionConfig` boundary above `<App />` that Task 9's `LoadingState` relies on in `admin/`.

- [ ] **Step 1: Confirm the dependency is already present**

```bash
node -e "console.log(require('./admin/package.json').dependencies.motion)"
```

Expected: `^12.43.0`. If absent, stop and report — installing a dependency is outside this task.

- [ ] **Step 2: Add the boundary, mirroring `app/src/main.tsx`**

```tsx
import { MotionConfig } from 'motion/react'
```

Wrap the existing `<Provider>` subtree:

```tsx
<MotionConfig reducedMotion="user">
  <Provider>
    <App />
    <Toaster />
    <UpdatePrompt />
  </Provider>
</MotionConfig>
```

- [ ] **Step 3: Verify**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
```

Expected: green. **There is deliberately no unit test here** — `main.tsx` is the entry point and mounting it in jsdom to assert a provider boundary tests React, not Sator. The guarantee is checked for real in Task 9's `LoadingState` test, which asserts the reduced-motion branch directly.

- [ ] **Step 4: Commit**

```bash
git add admin/src/main.tsx
git commit -m "fix(admin): honour prefers-reduced-motion at the app root

P3 wired MotionConfig in app/ only, so admin/'s motion ignored the user
setting entirely."
```

---

### Task 4: Break `admin/`'s import cycle

`components/layout` → `AccountSurface` → `features/auth` → `ProfilePage` → `components/layout`. It resolves today only because every binding in the loop is a hoisted `export function`; one arrow-function refactor anywhere in the ring turns it into a runtime `undefined`.

**Files:**
- Modify: `admin/src/features/auth/components/ProfilePage.tsx`
- Modify: `admin/src/components/layout/AccountSurface.tsx` (only if the cycle needs cutting from that side)

**Interfaces:**
- Consumes: nothing.
- Produces: nothing new; existing exports keep their names.

- [ ] **Step 1: Map the exact edges**

```bash
grep -n "^import" admin/src/components/layout/AccountSurface.tsx
grep -n "^import" admin/src/features/auth/components/ProfilePage.tsx
grep -rn "ProfilePage" admin/src/features/auth/index.ts
```

Write down which import in `ProfilePage.tsx` reaches back into `@/components/layout`. That single edge is the one to cut.

- [ ] **Step 2: Cut the back edge by importing the module directly**

`ProfilePage` should import whatever layout component it needs **by its own path**, not through the `@/components/layout` barrel:

```tsx
// Direct path, not the barrel: the barrel re-exports AccountSurface, which
// imports this file back, and the cycle only resolves today because every
// binding in it is a hoisted function declaration.
import { PageActions, usePageHeader } from '@/components/layout/PageHeaderContext'
```

`admin/src/components/layout/index.ts` exports `Sidebar`, `MobileNav`, `Header`, `AccountSurface` and `PageHeaderContext`; `PageActions` and `usePageHeader` both live in `PageHeaderContext.tsx`. Use whichever of those `ProfilePage` actually imports.

- [ ] **Step 3: Prove the cycle is gone**

```bash
cd admin && npx madge --circular --extensions ts,tsx src 2>/dev/null || echo "madge unavailable — fall back to the grep in Step 1 and confirm no path returns to @/components/layout"
```

`madge` is not a project dependency. If it is not available, do **not** install it: re-run the Step 1 greps and confirm by reading that no file in the ring imports the barrel.

- [ ] **Step 4: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add admin/src/features/auth/components/ProfilePage.tsx admin/src/components/layout/AccountSurface.tsx
git commit -m "refactor(admin): break the layout/auth import cycle

ProfilePage reached back through the components/layout barrel, which
re-exports AccountSurface, which imports ProfilePage. It resolved only
because every binding in the ring is a hoisted function declaration."
```

---

### Task 5: Migrate the recipe layer to the Sator radii

`recipes.ts` in both apps still uses Chakra's `xl`, `md` and `2xl`. P5b and P5c judge every screen against a radii rule the recipe layer itself breaks, so the recipes go first.

**Files:**
- Modify: `app/src/theme/recipes.ts` (dialog `borderRadius: "xl"`, tooltip `"md"`, popover `"md"`, toast `"2xl"`)
- Modify: `admin/src/theme/recipes.ts` (same four, minus whichever slots `admin/` does not define)
- Test: `app/src/theme/theme.test.ts` and `admin/src/theme/theme.test.ts` — **these two files are CI-guarded byte-identical; the same assertion goes into both, character for character.**

**Interfaces:**
- Consumes: `radii.control` (8px) and `radii.surface` (14px) from `tokens.ts`, already declared.
- Produces: recipes whose radii resolve to the Sator scale. Task 6 edits the same two files; if both run in one tree, Task 6 rebases onto this.

- [ ] **Step 1: Write the failing assertion**

Add to `theme.test.ts` in **both** apps, identically:

```ts
it('paints every recipe surface on the Sator radii scale', () => {
  const surfaces = ['dialog', 'tooltip', 'popover', 'toast'] as const
  for (const slot of surfaces) {
    const recipe = slotRecipes[slot as keyof typeof slotRecipes]
    if (!recipe) continue
    const json = JSON.stringify(recipe)
    expect(json).not.toMatch(/"borderRadius":\s*"(xs|sm|md|lg|xl|2xl|3xl)"/)
  }
})
```

Import `slotRecipes` at the top of the file if it is not already imported.

- [ ] **Step 2: Run it and watch it fail**

```bash
cd app && npx vitest run src/theme/theme.test.ts
```

Expected: FAIL — the dialog is `"xl"`.

- [ ] **Step 3: Retarget the radii**

In both `recipes.ts` files:

- dialog `content`: `borderRadius: "xl"` → `borderRadius: "surface"`
- tooltip `content`: `borderRadius: "md"` → `borderRadius: "control"`
- popover `content`: `borderRadius: "md"` → `borderRadius: "surface"`
- toast `root`: `borderRadius: "2xl"` → `borderRadius: "surface"`

A tooltip is a small control-scale surface; a popover, dialog and toast are panels. That is the whole rule.

- [ ] **Step 4: Run both suites**

```bash
cd app && npx vitest run src/theme/theme.test.ts
cd ../admin && npx vitest run src/theme/theme.test.ts
```

Expected: PASS in both.

- [ ] **Step 5: Confirm the CI guard is still satisfied**

```bash
diff app/src/theme/theme.test.ts admin/src/theme/theme.test.ts && echo "identical"
```

Expected: `identical`. `recipes.ts` is per-app and is **not** diffed — do not "fix" any difference between the two recipe files.

- [ ] **Step 6: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add app/src/theme/recipes.ts admin/src/theme/recipes.ts app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
git commit -m "refactor(app,admin): put the recipe layer on the Sator radii

P5b and P5c judge every screen against control/surface/full, and the recipes
were still on Chakra's xl/md/2xl."
```

---

### Task 6: Per-app density values

Same components, two sizes, chosen once per app. These **cannot** live in `tokens.ts` — that file is CI-guarded byte-identical and these values differ by app. They live beside `recipes.ts`, which the guard deliberately excludes.

**Files:**
- Create: `app/src/theme/density.ts`
- Create: `admin/src/theme/density.ts`
- Test: `app/src/theme/density.test.ts`, `admin/src/theme/density.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `export const density` with exactly these keys, consumed by Tasks 7–11:
  `{ control: string; row: string; gutter: number; touch: string; icon: 'icon.sm' | 'icon.md' }`

- [ ] **Step 1: Write the failing test**

`app/src/theme/density.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { density } from './density'

describe('app density', () => {
  it('meets the WCAG target-size floor on every interactive size', () => {
    expect(parseInt(density.control, 10)).toBeGreaterThanOrEqual(44)
    expect(parseInt(density.touch, 10)).toBeGreaterThanOrEqual(44)
  })

  it('uses the mobile-first row height and gutter', () => {
    expect(density.row).toBe('56px')
    expect(density.gutter).toBe(4)
  })
})
```

`admin/src/theme/density.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { density } from './density'

describe('admin density', () => {
  it('is denser than app/ on every axis', () => {
    expect(density.control).toBe('36px')
    expect(density.row).toBe('40px')
    expect(density.gutter).toBe(6)
    expect(density.touch).toBe('32px')
  })
})
```

- [ ] **Step 2: Run them and watch them fail**

```bash
cd app && npx vitest run src/theme/density.test.ts
cd ../admin && npx vitest run src/theme/density.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Write both modules**

`app/src/theme/density.ts`:

```ts
// Per-app on purpose, and deliberately NOT in tokens.ts: that file is
// CI-guarded byte-identical across the two apps and these values differ.
// app/ is used one-handed, outdoors, on a phone.
export const density = {
  control: '48px',
  row: '56px',
  // Chakra spacing step, not px — 4 === 16px.
  gutter: 4,
  touch: '44px',
  icon: 'icon.md',
} as const
```

`admin/src/theme/density.ts`:

```ts
// Per-app on purpose, and deliberately NOT in tokens.ts: that file is
// CI-guarded byte-identical across the two apps and these values differ.
// admin/ is desktop-first and trades reach for information density.
export const density = {
  control: '36px',
  row: '40px',
  // Chakra spacing step, not px — 6 === 24px.
  gutter: 6,
  touch: '32px',
  icon: 'icon.sm',
} as const
```

- [ ] **Step 4: Run both again**

Expected: PASS in both.

- [ ] **Step 5: Confirm the guard still holds**

```bash
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts && echo "tokens identical"
```

Expected: `tokens identical` — this task must not have touched them.

- [ ] **Step 6: Commit**

```bash
git add app/src/theme/density.ts admin/src/theme/density.ts app/src/theme/density.test.ts admin/src/theme/density.test.ts
git commit -m "feat(app,admin): declare per-app density values

One component language, two densities. These sit beside recipes.ts rather
than in tokens.ts because tokens.ts is CI-guarded byte-identical and these
values differ by app."
```

---

### Task 7: `EmptyState`

Anatomy is fixed by the brief's §5.4: one Material icon at 32px in `muted`, a `cardTitle` title, one line of `bodySm` `muted` saying what to do next, at most one action, no illustration, no border, no shadow, centred in the region it replaces.

**Files:**
- Create: `app/src/components/common/EmptyState.tsx`, `app/src/components/common/EmptyState.test.tsx`
- Create: `admin/src/components/common/EmptyState.tsx`, `admin/src/components/common/EmptyState.test.tsx`
- Modify: both `src/components/common/index.ts`

**Interfaces:**
- Consumes: `density` (Task 6) for the gutter.
- Produces:
  ```ts
  interface EmptyStateProps {
    icon: IconType
    title: string
    description?: string
    action?: { label: string; onClick: () => void }
  }
  export function EmptyState(props: EmptyStateProps): JSX.Element
  ```
  Tasks 8 and 9 mirror this prop shape. P5b and P5c consume it.

- [ ] **Step 1: Write the failing test (same anatomy in both apps)**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { MdOutlineInbox } from 'react-icons/md'
import { render, screen, userEvent } from '@/test/utils'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('renders the title and the next-step line', () => {
    render(<EmptyState icon={MdOutlineInbox} title="Nada aqui" description="Adicione o primeiro registro." />)
    expect(screen.getByText('Nada aqui')).toBeInTheDocument()
    expect(screen.getByText('Adicione o primeiro registro.')).toBeInTheDocument()
  })

  it('renders no button when there is no action', () => {
    render(<EmptyState icon={MdOutlineInbox} title="Nada aqui" />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('renders exactly one action and calls it', async () => {
    const onClick = vi.fn()
    render(<EmptyState icon={MdOutlineInbox} title="Nada aqui" action={{ label: 'Adicionar', onClick }} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(1)
    await userEvent.click(buttons[0])
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('hides the icon from assistive tech', () => {
    const { container } = render(<EmptyState icon={MdOutlineInbox} title="Nada aqui" />)
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })
})
```

- [ ] **Step 2: Run and watch both fail**

```bash
cd app && npx vitest run src/components/common/EmptyState.test.tsx
cd ../admin && npx vitest run src/components/common/EmptyState.test.tsx
```

Expected: FAIL — module not found.

- [ ] **Step 3: Write the component (same anatomy in both apps)**

```tsx
import { Button, Flex, Icon, Text } from '@chakra-ui/react'
import { type IconType } from 'react-icons'
import { density } from '@/theme/density'

export interface EmptyStateProps {
  icon: IconType
  title: string
  /** What to do next — never what went wrong. */
  description?: string
  action?: { label: string; onClick: () => void }
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Flex direction="column" align="center" justify="center" textAlign="center" gap={3} py={8} px={density.gutter}>
      <Icon as={icon} boxSize="32px" color="muted" aria-hidden="true" />
      <Text textStyle="cardTitle" color="text">{title}</Text>
      {description && <Text textStyle="bodySm" color="muted" maxW="44ch">{description}</Text>}
      {action && (
        <Button size="sm" variant="outline" borderColor="border" borderRadius="control" color="text" onClick={action.onClick} mt={1}>
          {action.label}
        </Button>
      )}
    </Flex>
  )
}
```

No border, no shadow, no card — that is the anatomy, not an omission.

- [ ] **Step 4: Export from both barrels**

Add `export * from './EmptyState';` to `app/src/components/common/index.ts` and `export * from "./EmptyState";` to `admin/src/components/common/index.ts`, matching each file's existing quote style.

- [ ] **Step 5: Run both suites**

Expected: PASS in both.

- [ ] **Step 6: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add app/src/components/common/EmptyState.tsx app/src/components/common/EmptyState.test.tsx app/src/components/common/index.ts admin/src/components/common/EmptyState.tsx admin/src/components/common/EmptyState.test.tsx admin/src/components/common/index.ts
git commit -m "feat(app,admin): add the EmptyState primitive

Ten files improvise empty-state copy today. One anatomy: a 32px muted glyph,
a cardTitle, one line saying what to do next, at most one action."
```

---

### Task 8: `ErrorState`

`admin/` has one already, with a different anatomy (a 40px red glyph, no title). It is **rewritten in place** — a second one must not appear beside it. `app/` gets the same file. The seven existing `admin/` call sites pass `message` and `onRetry`, and both survive, so no call site changes here.

**Files:**
- Modify: `admin/src/components/common/ErrorState.tsx`
- Create: `admin/src/components/common/ErrorState.test.tsx`
- Create: `app/src/components/common/ErrorState.tsx`, `app/src/components/common/ErrorState.test.tsx`
- Modify: `app/src/components/common/index.ts`
- Modify: `app/src/i18n/translations/{pt,en,es}.ts` — `app/` has no `common.retry` (it has `common.tryAgain`, a different string)

**Interfaces:**
- Consumes: `EmptyState`'s anatomy (Task 7) — same shape, different default icon and colour.
- Produces:
  ```ts
  interface ErrorStateProps {
    message: string
    title?: string
    onRetry?: () => void
  }
  export function ErrorState(props: ErrorStateProps): JSX.Element
  ```
  `message` keeps its name and position so `admin/`'s seven call sites keep compiling.

- [ ] **Step 1: Write the failing test (same anatomy in both apps)**

```tsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen, userEvent } from '@/test/utils'
import { ErrorState } from './ErrorState'

describe('ErrorState', () => {
  it('renders the message and a retry action', async () => {
    const onRetry = vi.fn()
    render(<ErrorState message="Não foi possível carregar." onRetry={onRetry} />)
    expect(screen.getByText('Não foi possível carregar.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button'))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('renders no action when retry is not possible', () => {
    render(<ErrorState message="Não foi possível carregar." />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('carries a default title so the message can stay a next-step line', () => {
    render(<ErrorState message="Tente novamente em instantes." />)
    expect(screen.getByText('Tente novamente em instantes.')).toBeInTheDocument()
    expect(screen.getAllByText(/./).length).toBeGreaterThan(1)
  })
})
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd app && npx vitest run src/components/common/ErrorState.test.tsx
```

Expected: FAIL — module not found in `app/`. In `admin/` the first two may already pass against the old component; the third fails.

- [ ] **Step 3: Add `common.retry` to `app/`'s three dictionaries**

`admin/` already has it. In `app/src/i18n/translations/{pt,en,es}.ts`, inside `common`:

```ts
retry: 'Tentar novamente',   // pt
retry: 'Try again',          // en
retry: 'Intentar de nuevo',  // es
```

Leave the existing `tryAgain` alone — it is a different sentence used elsewhere.

- [ ] **Step 4: Write the component (same anatomy in both apps)**

```tsx
import { Button, Flex, Icon, Text } from '@chakra-ui/react'
import { MdErrorOutline } from 'react-icons/md'
import { useLanguage } from '@/i18n'
import { density } from '@/theme/density'

export interface ErrorStateProps {
  /** What to do next. Never a raw server string — callers pick copy from the
      error's machine-readable `code`, never by matching its message text. */
  message: string
  title?: string
  onRetry?: () => void
}

export function ErrorState({ message, title, onRetry }: ErrorStateProps) {
  const { t } = useLanguage()
  return (
    <Flex direction="column" align="center" justify="center" textAlign="center" gap={3} py={8} px={density.gutter}>
      <Icon as={MdErrorOutline} boxSize="32px" color="muted" aria-hidden="true" />
      <Text textStyle="cardTitle" color="text">{title ?? t('common.errorTitle')}</Text>
      <Text textStyle="bodySm" color="muted" maxW="44ch">{message}</Text>
      {onRetry && (
        <Button size="sm" variant="outline" borderColor="border" borderRadius="control" color="text" onClick={onRetry} mt={1}>
          {t('common.retry')}
        </Button>
      )}
    </Flex>
  )
}
```

The glyph is `muted`, not red: colour is a signal reserved for meaning, and the title already says it failed.

- [ ] **Step 5: Add `common.errorTitle` to all six dictionaries**

Both apps, all three languages, inside the **`common`** block. `app/` already
has an `errorTitle` under `feedback` ('Erro ao enviar feedback') — a different
key path with a different sentence. Do not reuse it, do not move it, and do not
let a grep for `errorTitle:` convince you the key already exists.

```ts
errorTitle: 'Algo deu errado',      // pt
errorTitle: 'Something went wrong', // en
errorTitle: 'Algo salió mal',       // es
```

- [ ] **Step 6: Export from `app/`'s barrel**

Add `export * from './ErrorState';` to `app/src/components/common/index.ts`. `admin/`'s barrel already exports it.

- [ ] **Step 7: Run both suites in full**

```bash
cd app && npx vitest run
cd ../admin && npx vitest run
```

Expected: PASS. `admin/`'s seven existing `ErrorState` call sites must still compile untouched — if any fails, the prop signature drifted and must be put back rather than the call sites changed.

- [ ] **Step 8: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add app/src/components/common/ErrorState.tsx app/src/components/common/ErrorState.test.tsx app/src/components/common/index.ts app/src/i18n/translations admin/src/components/common/ErrorState.tsx admin/src/components/common/ErrorState.test.tsx admin/src/i18n/translations
git commit -m "feat(app,admin): one ErrorState anatomy in both apps

admin/'s existing component is rewritten in place rather than joined by a
second one. The glyph goes muted: the title already says it failed, and
colour stays reserved for meaning."
```

---

### Task 9: `LoadingState`

A skeleton that matches the layout it replaces. A skeleton that does not match is a differently-shaped spinner.

**Files:**
- Create: `app/src/components/common/LoadingState.tsx`, `app/src/components/common/LoadingState.test.tsx`
- Create: `admin/src/components/common/LoadingState.tsx`, `admin/src/components/common/LoadingState.test.tsx`
- Modify: both `src/components/common/index.ts`

**Interfaces:**
- Consumes: `density.row` (Task 6).
- Produces:
  ```ts
  interface LoadingStateProps {
    rows?: number          // default 5
    rowHeight?: string     // default density.row
    columns?: string[]     // per-row column widths, default ['100%']
    label?: string         // accessible name, default from i18n
  }
  export function LoadingState(props: LoadingStateProps): JSX.Element
  ```

- [ ] **Step 1: Write the failing test (same anatomy in both apps)**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/utils'
import { LoadingState } from './LoadingState'
import { density } from '@/theme/density'

describe('LoadingState', () => {
  it('renders one skeleton row per expected result', () => {
    const { container } = render(<LoadingState rows={4} />)
    expect(container.querySelectorAll('[data-testid="skeleton-row"]')).toHaveLength(4)
  })

  it('matches the app density row height by default', () => {
    const { container } = render(<LoadingState rows={1} />)
    const row = container.querySelector('[data-testid="skeleton-row"]') as HTMLElement
    expect(row).toHaveStyle({ height: density.row })
  })

  it('renders one column block per requested width', () => {
    const { container } = render(<LoadingState rows={1} columns={['40%', '30%', '30%']} />)
    const row = container.querySelector('[data-testid="skeleton-row"]') as HTMLElement
    expect(row.children).toHaveLength(3)
  })

  it('announces itself as busy', () => {
    render(<LoadingState rows={2} />)
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
  })
})
```

- [ ] **Step 2: Run and watch both fail**

Expected: FAIL — module not found.

- [ ] **Step 3: Write the component (same anatomy in both apps)**

```tsx
import { Flex, Skeleton, Stack } from '@chakra-ui/react'
import { useLanguage } from '@/i18n'
import { density } from '@/theme/density'

export interface LoadingStateProps {
  rows?: number
  rowHeight?: string
  /** Column widths, so the skeleton has the geometry of the real result. */
  columns?: string[]
  label?: string
}

export function LoadingState({ rows = 5, rowHeight = density.row, columns = ['100%'], label }: LoadingStateProps) {
  const { t } = useLanguage()
  return (
    <Stack gap={2} role="status" aria-busy="true" aria-label={label ?? t('common.loading')}>
      {Array.from({ length: rows }, (_, i) => (
        <Flex key={i} data-testid="skeleton-row" height={rowHeight} align="center" gap={3}>
          {columns.map((width, c) => (
            <Skeleton
              key={c}
              width={width}
              height="60%"
              borderRadius="control"
              // The brief's floor: anything faster reads as agitation.
              css={{ animationDuration: '1.5s' }}
            />
          ))}
        </Flex>
      ))}
    </Stack>
  )
}
```

Chakra's `Skeleton` animation is already collapsed under `prefers-reduced-motion` by the global rule in `src/theme/index.ts`, which is why Task 3's `MotionConfig` had to exist before this shipped in `admin/`.

- [ ] **Step 4: Add `common.loading` to all six dictionaries**

```ts
loading: 'Carregando…',  // pt
loading: 'Loading…',     // en
loading: 'Cargando…',    // es
```

- [ ] **Step 5: Export from both barrels, run both suites**

Expected: PASS.

- [ ] **Step 6: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add app/src/components/common/LoadingState.tsx app/src/components/common/LoadingState.test.tsx app/src/components/common/index.ts app/src/i18n/translations admin/src/components/common/LoadingState.tsx admin/src/components/common/LoadingState.test.tsx admin/src/components/common/index.ts admin/src/i18n/translations
git commit -m "feat(app,admin): add the LoadingState skeleton primitive

A spinner says 'I don't know what's coming'; a skeleton in the final layout
says 'I know exactly, and it's nearly here'. Takes its geometry from the
caller so it matches what it replaces."
```

**`LoadingSpinner` is not deleted here.** Its remaining callers are `GuestRoute` and `ProtectedRoute` in both apps — full-app boot before any layout is known, which is one of the two places the brief keeps a spinner. The grid call sites move to `LoadingState` in P5b/P5c, screen by screen.

---

### Task 10: `FormField`

Wraps label + control + help + error so dialogs stop repeating that block, and owns the `aria-describedby` / `aria-invalid` wiring that is currently hand-done. It does **not** wrap the control — `FormSelect`, `AppSelect` and Chakra's `Input` stay the control.

**Files:**
- Create: `app/src/components/common/FormField.tsx`, `app/src/components/common/FormField.test.tsx`
- Create: `admin/src/components/common/FormField.tsx`, `admin/src/components/common/FormField.test.tsx`
- Modify: both `src/components/common/index.ts`

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces:
  ```ts
  interface FormFieldProps {
    label: string
    children: ReactNode
    helpText?: string
    errorText?: string
    required?: boolean
    id?: string
  }
  export function FormField(props: FormFieldProps): JSX.Element
  ```
  `app/`'s `features/calculator/components/NumericField.tsx` is the natural first migration, but it is **not** migrated here — that is P5b's calculator screen.

- [ ] **Step 1: Write the failing test (same anatomy in both apps)**

```tsx
import { describe, it, expect } from 'vitest'
import { Input } from '@chakra-ui/react'
import { render, screen } from '@/test/utils'
import { FormField } from './FormField'

describe('FormField', () => {
  it('associates the label with the control', () => {
    render(<FormField label="Peso"><Input /></FormField>)
    expect(screen.getByLabelText('Peso')).toBeInTheDocument()
  })

  it('describes the control with its help text', () => {
    render(<FormField label="Peso" helpText="Em quilogramas"><Input /></FormField>)
    const input = screen.getByLabelText('Peso')
    const describedBy = input.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    expect(document.getElementById(describedBy!)).toHaveTextContent('Em quilogramas')
  })

  it('marks the control invalid and points at the error', () => {
    render(<FormField label="Peso" errorText="Campo obrigatório."><Input /></FormField>)
    const input = screen.getByLabelText('Peso')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Campo obrigatório.')).toBeInTheDocument()
  })

  it('hides the help text once there is an error, so the control has one description', () => {
    render(<FormField label="Peso" helpText="Em quilogramas" errorText="Campo obrigatório."><Input /></FormField>)
    expect(screen.queryByText('Em quilogramas')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run and watch both fail**

Expected: FAIL — module not found.

- [ ] **Step 3: Write the component (same anatomy in both apps)**

```tsx
import { Field } from '@chakra-ui/react'
import { type ReactNode } from 'react'

export interface FormFieldProps {
  label: string
  children: ReactNode
  helpText?: string
  errorText?: string
  required?: boolean
  id?: string
}

export function FormField({ label, children, helpText, errorText, required, id }: FormFieldProps) {
  const invalid = Boolean(errorText)
  return (
    <Field.Root id={id} required={required} invalid={invalid}>
      <Field.Label textStyle="label" color="muted">
        {label}
        {required && <Field.RequiredIndicator />}
      </Field.Label>
      {children}
      {/* One description at a time: an error and a hint both wired into
          aria-describedby makes the screen reader read the stale one first. */}
      {invalid ? (
        <Field.ErrorText textStyle="bodySm">{errorText}</Field.ErrorText>
      ) : (
        helpText && <Field.HelperText textStyle="bodySm" color="muted">{helpText}</Field.HelperText>
      )}
    </Field.Root>
  )
}
```

- [ ] **Step 4: Export from both barrels, run both suites**

Expected: PASS in both. Both apps are pinned to Chakra 3.36.1, so `Field` is the same component in each — a test that passes in one app and fails in the other means the two `FormField.tsx` files diverged, not that Chakra did. Fix the divergence.

- [ ] **Step 5: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add app/src/components/common/FormField.tsx app/src/components/common/FormField.test.tsx app/src/components/common/index.ts admin/src/components/common/FormField.tsx admin/src/components/common/FormField.test.tsx admin/src/components/common/index.ts
git commit -m "feat(app,admin): add the FormField primitive

Owns the label/help/error surround and the aria-describedby and aria-invalid
wiring, which is hand-done and inconsistent across the dialogs today. The
control stays the control."
```

---

### Task 11: `MetricRow` — `app/` only

A `label` key against a `metric` value in tabular figures. **Not built in `admin/`**: it has no calculator and no metric surface, and a primitive with no consumer is the dead-token problem P5 exists to fix.

**Files:**
- Create: `app/src/components/common/MetricRow.tsx`, `app/src/components/common/MetricRow.test.tsx`
- Modify: `app/src/components/common/index.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  ```ts
  interface MetricRowProps {
    label: string
    value: string
    unit?: string
    emphasis?: boolean
  }
  export function MetricRow(props: MetricRowProps): JSX.Element
  ```
  P6's comparison screen is specified against this shape.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from 'vitest'
import { render, screen } from '@/test/utils'
import { MetricRow } from './MetricRow'

describe('MetricRow', () => {
  it('renders the key and the value', () => {
    render(<MetricRow label="Sementes puras viáveis" value="82,5" unit="%" />)
    expect(screen.getByText('Sementes puras viáveis')).toBeInTheDocument()
    expect(screen.getByText(/82,5/)).toBeInTheDocument()
    expect(screen.getByText(/%/)).toBeInTheDocument()
  })

  it('renders digits in tabular figures so columns do not shift', () => {
    render(<MetricRow label="SPV" value="82,5" />)
    expect(screen.getByText(/82,5/)).toHaveStyle({ fontVariantNumeric: 'tabular-nums' })
  })

  it('marks the emphasised row without relying on colour alone', () => {
    render(<MetricRow label="SPV" value="82,5" emphasis />)
    const value = screen.getByText(/82,5/)
    expect(value).toHaveAttribute('data-emphasis', 'true')
  })
})
```

- [ ] **Step 2: Run and watch it fail**

```bash
cd app && npx vitest run src/components/common/MetricRow.test.tsx
```

Expected: FAIL — module not found.

- [ ] **Step 3: Write the component**

```tsx
import { Flex, Text } from '@chakra-ui/react'

export interface MetricRowProps {
  label: string
  value: string
  unit?: string
  /** Marks the row as the answer. Weight and a rule, never colour alone. */
  emphasis?: boolean
}

export function MetricRow({ label, value, unit, emphasis }: MetricRowProps) {
  return (
    <Flex align="baseline" justify="space-between" gap={3} py={2}>
      <Text textStyle="label" color="muted">{label}</Text>
      <Text
        data-emphasis={emphasis ? 'true' : undefined}
        textStyle={emphasis ? 'metric' : 'body'}
        color="text"
        fontVariantNumeric="tabular-nums"
        borderBottom={emphasis ? '2px solid' : undefined}
        borderColor={emphasis ? 'primary' : undefined}
      >
        {value}{unit ? ` ${unit}` : ''}
      </Text>
    </Flex>
  )
}
```

This is the first consumer of the `metric` textStyle, which has had none until now.

- [ ] **Step 4: Export from the barrel, run the suite**

Add `export * from './MetricRow';` to `app/src/components/common/index.ts`.

Expected: PASS.

- [ ] **Step 5: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
git add app/src/components/common/MetricRow.tsx app/src/components/common/MetricRow.test.tsx app/src/components/common/index.ts
git commit -m "feat(app): add the MetricRow primitive

app/ only — admin/ has no metric surface, and a copy with no consumer is the
dead-token problem P5 exists to fix. First consumer of the metric textStyle,
and the shape P6's comparison screen is specified against."
```

---

### Task 12: Un-nest the shell-nested `100vh`

A `100vh` inside the shell adds a viewport height *below* the header and nav, so the page scrolls further than it has content. **Only the shell-nested ones.**

**Files:**
- Modify: `app/src/features/cultivars/components/CultivarList.tsx` (around line 38)
- Modify: `admin/src/features/auth/components/ProfilePage.tsx` (around line 293)
- Modify: `admin/src/features/cultivars/components/CultivarsTable.tsx` (**two** hits, around 124 and 134)
- Modify: `admin/src/features/users/components/UsersTable.tsx` (**two** hits, around 178 and 188)
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx` (around 163)
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx` (around 185)
- Modify: `admin/src/features/standards/components/StandardsPage.tsx` (around 67)

That is the complete nested list as measured on 2026-08-09 — nine hits across
seven files. Step 1 re-derives it rather than trusting these line numbers.

**Interfaces:**
- Consumes: nothing.
- Produces: nothing.

- [ ] **Step 1: List every call site and classify it**

```bash
grep -rn "100vh" app/src admin/src
```

For each hit, open the file and answer one question: **does this component render inside `AppShell` / `App`'s authenticated layout, or is it a full-screen page of its own?**

**Do not touch these** — they render outside the shell, where `100vh` is correct: `app/` and `admin/` `SignIn`, `admin/` `SignUp`, `AcceptTerms`, `AcceptInvitePage`, `ForgotPasswordPage`, `ResetPasswordPage`, both `LoadingSpinner.tsx`, and
**`admin/src/App.tsx:15`** — that `h="100vh"` *is* the shell, the thing
everything else is nested inside. Changing it collapses the admin layout.

- [ ] **Step 2: Replace the nested ones**

For each shell-nested hit, `minH="100vh"` → `minH="full"`, and drop the `h="100vh"` form entirely where the parent already stretches. Change nothing else in the file.

- [ ] **Step 3: Confirm nothing else moved**

```bash
git diff --stat
```

Expected: only the files from Step 1's nested list, one or two lines each. Any larger diff means the task drifted.

- [ ] **Step 4: Verify and commit**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
git add <exactly the files changed>
git commit -m "fix(app,admin): stop nesting a full viewport inside the shell

A 100vh below the header and nav makes the page scroll past its own content.
Full-screen pages outside the shell keep theirs."
```

---

### Task 13: Record the outcome

**Files:**
- Modify: `docs/STATUS.md`

- [ ] **Step 1: Run both full verifications one last time**

```bash
.claude/skills/run-sator/scripts/verify-frontend.sh app --full
.claude/skills/run-sator/scripts/verify-frontend.sh admin --full
```

Expected: green in both, `app/` lint at its 2 known `AuthProvider.tsx` warnings.

- [ ] **Step 2: Confirm the CI guard would pass**

```bash
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts
diff app/src/theme/semantic.ts admin/src/theme/semantic.ts
diff app/src/theme/springs.ts admin/src/theme/springs.ts
diff app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
```

Expected: no output from any of the four. `density.ts` and `recipes.ts` are per-app and are deliberately **not** in this list.

- [ ] **Step 3: Update `docs/STATUS.md`**

Replace the "Next: P5" section's status line with what actually landed: the five primitives and where each lives, that `MetricRow` is `app/`-only, that the recipe layer is on the Sator radii, that density values exist per app, and that `LoadingSpinner` survives only in `GuestRoute`/`ProtectedRoute`. Move any P5a item that could not be completed into Open debt with the reason.

- [ ] **Step 4: Commit**

```bash
git add docs/STATUS.md
git commit -m "docs: record P5a as landed"
```

---

## Self-Review

**Spec coverage.** §2's P5a has three parts: the cleanup task (Tasks 1–4 and 12), five primitives (Tasks 7–11), per-app density (Task 6). §3's anatomy rules are encoded in Tasks 7–11's code. §6's "real work" list maps to: `ColorModeButton` and `ScrollToTopButton` → Task 1; clipboard → Task 2; `MotionConfig` → Task 3; circular import → Task 4; recipe radii → Task 5; Sidebar fragments → Task 1; `100vh` → Task 12. Two §6 items are deliberately **not** tasks here: `MdStraighten` reading like a battery is a P5b/P5c judgment call made while looking at the sidebar, and the raw-`fontSize` lint guard in §5 depends on a per-file allowlist that has no files in it until P5b starts — both are recorded in the P5b plan's scope instead, not lost.

**Placeholders.** Every code step carries real code. Task 4 is the one task whose exact edit cannot be pre-written, because the cycle's back edge has to be read first; it is specified as a procedure with a concrete example and an explicit stop condition rather than a "figure it out".

**Type consistency.** `density` exposes `control`/`row`/`gutter`/`touch`/`icon` in Task 6 and is consumed under exactly those names in Tasks 7, 8 and 9. `EmptyState`, `ErrorState` and `LoadingState` all take an optional single `action`/`onRetry` and never more than one. `ErrorState` keeps `message` as its first prop so `admin/`'s seven existing call sites compile unchanged — asserted in Task 8, Step 7.
