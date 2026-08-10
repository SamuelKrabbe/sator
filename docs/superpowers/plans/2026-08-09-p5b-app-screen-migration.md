# P5b — `app/` screen migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate every screen, dialog and shell component in `app/` onto the five P5a primitives and the P2/P2.5 token vocabulary, so that no file in `app/` renders a raw `fontSize` or a Chakra radius key.

**Architecture:** Nine screen-sized units, executed strictly one at a time. Two enabling tasks come first (test harness, mechanical guard). Each screen unit is a self-contained commit: compose on the primitives, replace raw type and radii with the seven `textStyle` roles and `control`/`surface`/`full`, update tests, append the migrated files to the guard's allowlist. Between units the coordinator takes four Chromium screenshots (390 and 1440, light and dark) and Samuel approves before the next unit starts. Rejecting a unit revises that unit only — nothing downstream is built on it.

**Tech Stack:** Vite + React 19 + TypeScript + Chakra UI 3.36.1 (pinned, no caret), `react-icons/md`, vitest + @testing-library/react (jsdom), Playwright/Chromium for the visual gate.

## Global Constraints

Every task's requirements implicitly include this section.

- **Spec:** `docs/superpowers/specs/2026-08-09-navigation-p5-component-sweep-design.md`, approved 2026-08-09. Its brief is `specs/2026-08-03-visual-direction-design.md`. Where the two disagree, the P5 spec wins.
- **Scope:** `app/` only. **Do not touch `admin/`,** with exactly one exception, in Task 2: two new radii added to `app/src/theme/tokens.ts` must be mirrored into `admin/src/theme/tokens.ts` because that file is inside the CI byte-identical guard. No other `admin/` file is touched. Two carried-forward `admin/` items (`MdStraighten` sidebar glyph, five `LoadingSpinner` grid call sites) belong to P5c.
- **Radii:** every radius in a migrated file is `control` (8px), `surface` (14px) or `full`. No `sm` / `md` / `lg` / `xl` / `2xl` / `3xl`, no raw px.
- **Type:** every type value is one of the seven roles — `pageTitle`, `sectionTitle`, `cardTitle`, `body`, `bodySm`, `label`, `metric` — applied via `textStyle`. **At most four roles per screen.** No `fontSize`, no `fontWeight` outside a role.
  - **A modal overlay — drawer or dialog — counts as its own surface with its own four-role budget,** separate from the screen that hosts it. Decided by Samuel on 2026-08-09 against P5b Task 6, where `CultivarList`'s grid and `CultivarDetails`'s drawer together use six roles. The cap governs what a reader takes in at once, and an open overlay covers its host; DOM co-mounting does not merge two budgets. This does **not** extend to non-modal surfaces that share the viewport with their host — those stay on one budget, as `LegalPage` + `MarkdownViewer` did in Task 3.
- **Spacing:** values come from `1 · 2 · 3 · 4 · 6 · 8 · 12`, or the semantic layout tokens `gutter` (1rem), `stack` (1.5rem), `section` (2rem). Per-app density values are in `app/src/theme/density.ts`: `control` 48px, `row` 56px, `gutter` 4 (Chakra step), `touch` 44px, `icon` `icon.md`.
- **Colour:** use the semantic roles in `src/theme/semantic.ts` (`primary`, `text`, `muted`, `border`, `surface`, `surfaceContainer`, `warningContainer`/`onWarningContainer`, …). **Never hand-pick a raw scale step** such as `pasture.600` or `gray.100` — that is a repeat review finding on this branch.
- **Restraint rule 4:** a secondary action is **always rendered and `disabled`**, never conditionally mounted.
- **`ErrorState` copy** is chosen from the API error's machine-readable `code`, never by matching message text.
- **Out of scope, do not propose:** `DataTable`, `Sheet` / bottom sheets (dialogs stay dialogs on mobile), the comparison screen's product redesign (P6 owns it), `Sator*` component prefixes.
- **`100vh`:** correct only outside the shell (`SignIn`, `AcceptTerms`). Inside the shell it must be `minH="full"`. Do not "fix" the full-screen pages.
- **Verification per task:** `.claude/skills/run-sator/scripts/verify-frontend.sh app` while iterating; `.claude/skills/run-sator/scripts/verify-frontend.sh app --full` before the commit. Both from the repo root.
- **Tests:** never write a vacuous assertion. Run every new test **red first** and confirm it fails *for the reason you intended* before implementing. Three vacuous assertions were found during P5a.
- **jsdom green is not evidence.** The suite guards behaviour only. Appearance is guarded by the per-unit Chromium gate, which is a gate, not a formality.
- **Comments:** short, only where non-obvious, and only *why* — never *what*.
- **Git:** commit by exact pathspec — `git commit -m "..." -- <paths>` — never a directory pathspec and never a bare `git add .`. Multiple agents share one git index; a sibling's staged work rides into a broad commit. If you find a file you did not change in your own commit, **stop and report it**; history repair belongs to the coordinator. Never merge to `main`, never push, never `--force`.
- **i18n:** Portuguese-first. Every new key must be added to all three of `src/i18n/translations/{pt,en,es}.ts`.

---

### Task 1: Wrap the test harness in `LanguageProvider`

`app/src/test/utils.tsx`'s `render` never wraps `LanguageProvider`. It works only because `LanguageContext`'s default `t` is bound to the pt dictionary, so every existing test asserts Portuguese copy *by accident*. P5b writes i18n-sensitive assertions, so the harness must assert Portuguese by choice before any screen work starts.

**Files:**
- Modify: `app/src/test/utils.tsx:15-23`, `app/src/test/utils.tsx:42-58`

**Interfaces:**
- Consumes: nothing.
- Produces: `render(ui, options?)` from `@/test/utils` now mounts `<Provider><Toaster/><LanguageProvider>{children}</LanguageProvider></Provider>`. `renderApp(initialRoute)` keeps its current signature and no longer nests a second `LanguageProvider`.

- [ ] **Step 1: Write the failing test**

Create `app/src/test/utils.test.tsx`:

`LanguageContext.ts:47-52` sets a default of `{ language: "pt", locale: pt-BR, setLanguage: () => {}, t: lookup(pt) }`. So **asserting `language === 'pt'` or any pt string proves nothing** — the default supplies both. The only observable difference is `setLanguage`: a no-op in the default, real in the provider.

```tsx
import { render, screen, userEvent } from '@/test/utils'
import { useLanguage } from '@/i18n'

function Probe() {
    const { t, setLanguage } = useLanguage()
    return (
        <>
            <button onClick={() => setLanguage('en')}>switch</button>
            <p>{t('common.retry')}</p>
        </>
    )
}

it('renders children inside a real LanguageProvider, not the context default', async () => {
    render(<Probe />)
    expect(screen.getByText('Tentar novamente')).toBeInTheDocument()
    // The context default's setLanguage is a no-op; only a real provider
    // re-renders with the English dictionary.
    await userEvent.click(screen.getByRole('button', { name: 'switch' }))
    expect(screen.getByText('Try again')).toBeInTheDocument()
})
```

Read `src/i18n/translations/en.ts` for the real `common.retry` string and match it.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd app && npx vitest run src/test/utils.test.tsx`

Expected: FAIL on the second assertion — `Unable to find an element with the text: Try again`, because the no-op `setLanguage` left the pt copy on screen. The first assertion passing is expected and is not the point. If the failure is anything else (module resolution, render error), fix that before continuing.

- [ ] **Step 3: Add the provider to the shared wrapper**

In `app/src/test/utils.tsx`, change `TestProvider` to:

```tsx
const TestProvider = ({ children }: { children: React.ReactNode }) => (
    <Provider>
        <Toaster />
        <LanguageProvider>{children}</LanguageProvider>
    </Provider>
)
```

Then remove the now-redundant inner `<LanguageProvider>` wrapper from `renderApp` (lines 45 and 55), leaving `MemoryRouter` wrapping `EventsContext.Provider` directly.

- [ ] **Step 4: Run the test and the whole suite**

Run: `cd app && npx vitest run src/test/utils.test.tsx`
Expected: PASS

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app`
Expected: green. (P5a left `app/` at 38 files / 217 tests; this task adds one file and one test.) If any existing test now fails, it depended on the accident — fix the test, do not revert the harness.

- [ ] **Step 5: Commit**

```bash
git commit -m "test(app): wrap the shared render in LanguageProvider" -- app/src/test/utils.tsx app/src/test/utils.test.tsx
```

---

### Task 2: Mechanical token guard with a growing allowlist

A rule nobody enforces decays. This guard fails on a Chakra radius key or a raw `fontSize` **in a migrated file only** — the allowlist starts empty and each screen task appends its own files. A repo-wide version would fail on day one against 45 call sites.

**Files:**
- Create: `app/scripts/check-migrated-tokens.mjs`
- Create: `app/scripts/migrated-files.json`
- Modify: `app/package.json` (add a `check:tokens` script)
- Modify: `.github/workflows/app-ci.yml` (add a step after "Set up env")
- Modify: `app/src/theme/tokens.ts` and `admin/src/theme/tokens.ts` (two new `radii` entries, byte-identical)
- Modify: `app/src/theme/theme.test.ts` and `admin/src/theme/theme.test.ts` if they enumerate the radii (grep before assuming they do)

**Interfaces:**
- Consumes: nothing.
- Produces: `npm run check:tokens` in `app/`, exit 0 clean / exit 1 with `path:line: <offending text>` lines. `app/scripts/migrated-files.json` is a JSON array of repo-relative-to-`app/` paths, e.g. `["src/features/legal/components/LegalPage.tsx"]`. Every later task appends to it.

- [ ] **Step 1: Write the allowlist, empty**

Create `app/scripts/migrated-files.json`:

```json
[]
```

- [ ] **Step 2: Write the checker**

Create `app/scripts/check-migrated-tokens.mjs`:

```js
#!/usr/bin/env node
// Guards P5b's migrated files only. The list grows one screen at a time;
// a repo-wide check would fail on day one against the unmigrated screens.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const appRoot = path.resolve(here, '..')
const files = JSON.parse(readFileSync(path.join(here, 'migrated-files.json'), 'utf8'))

const SCALE_KEY = '(?:xs|sm|md|lg|xl|2xl|3xl|4xl)'
const RADIUS_PROP = '(?:borderRadius|rounded|borderStartStartRadius|borderTopLeftRadius)'
const LEGACY_RADIUS = new RegExp(`\\b${RADIUS_PROP}\\s*=\\s*(?:"${SCALE_KEY}"|\\{\\s*["']${SCALE_KEY}["']\\s*\\})`)
// Raw px radii are the same failure wearing a number: NavigationIndicator
// carries borderRadius="16px" / "28px".
const PX_RADIUS = new RegExp(`\\b${RADIUS_PROP}\\s*=\\s*"\\d+(?:px|rem)"`)
const RAW_FONT_SIZE = /\bfontSize\s*=/
// Chakra's Heading `size` prop is a type scale under another name, and every
// unmigrated screen uses it. Matched per-line, which is enough: every current
// call site puts `<Heading` and `size=` on one line.
const HEADING_SIZE = /<Heading\b[^>]*\bsize\s*=/

const failures = []
for (const rel of files) {
    const abs = path.join(appRoot, rel)
    const lines = readFileSync(abs, 'utf8').split('\n')
    lines.forEach((line, i) => {
        const at = `${rel}:${i + 1}`
        if (LEGACY_RADIUS.test(line)) failures.push(`${at}: legacy radius — use control/surface/full: ${line.trim()}`)
        if (PX_RADIUS.test(line)) failures.push(`${at}: raw px radius — use control/surface/full: ${line.trim()}`)
        if (RAW_FONT_SIZE.test(line)) failures.push(`${at}: raw fontSize — use a textStyle role: ${line.trim()}`)
        if (HEADING_SIZE.test(line)) failures.push(`${at}: Heading size — use a textStyle role: ${line.trim()}`)
    })
}

if (failures.length) {
    console.error(`check:tokens failed in ${failures.length} place(s):\n` + failures.join('\n'))
    process.exit(1)
}
console.log(`check:tokens clean across ${files.length} migrated file(s)`)
```

- [ ] **Step 3: Write the failing test**

Create `app/src/test/check-migrated-tokens.test.ts` — under `src/` so it is picked up by the same vitest `include` as every other suite, rather than relying on `scripts/` matching the default glob.

```ts
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { expect, it, afterEach } from 'vitest'

const appRoot = path.resolve(__dirname, '../..')
const script = path.join(appRoot, 'scripts/check-migrated-tokens.mjs')
const allowlist = path.join(appRoot, 'scripts/migrated-files.json')
const probeRel = 'scripts/__token-probe.tsx'
const probeAbs = path.join(appRoot, probeRel)

afterEach(() => {
    rmSync(probeAbs, { force: true })
})

function runAgainst(source: string) {
    const saved = readFileSync(allowlist, 'utf8')
    writeFileSync(probeAbs, source)
    writeFileSync(allowlist, JSON.stringify([probeRel]))
    try {
        execFileSync('node', [script], { encoding: 'utf8' })
        return { code: 0, out: '' }
    } catch (e) {
        const err = e as { status: number; stderr: string }
        return { code: err.status, out: err.stderr }
    } finally {
        writeFileSync(allowlist, saved)
    }
}

it('fails on a legacy Chakra radius key in a migrated file', () => {
    const { code, out } = runAgainst('<Box borderRadius="2xl" />')
    expect(code).toBe(1)
    expect(out).toContain('legacy radius')
})

it('fails on a raw fontSize in a migrated file', () => {
    const { code, out } = runAgainst('<Text fontSize="sm" />')
    expect(code).toBe(1)
    expect(out).toContain('raw fontSize')
})

it('fails on a raw px radius', () => {
    const { code, out } = runAgainst('<Box borderRadius="16px" />')
    expect(code).toBe(1)
    expect(out).toContain('raw px radius')
})

it('fails on a Heading size prop', () => {
    const { code, out } = runAgainst('<Heading size="md">x</Heading>')
    expect(code).toBe(1)
    expect(out).toContain('Heading size')
})

it('passes on control/surface radii and textStyle roles', () => {
    const { code } = runAgainst('<Box borderRadius="surface"><Heading textStyle="pageTitle" /><Text textStyle="bodySm" /></Box>')
    expect(code).toBe(0)
})
```

- [ ] **Step 4: Run it and confirm the reasons**

Run: `cd app && npx vitest run src/test/check-migrated-tokens.test.ts`

Expected: all five pass. Before accepting that, mutate the checker's `LEGACY_RADIUS` regex to `/$^/` and re-run: test 1 must fail. Restore the regex. This proves the assertions are not vacuous.

**Known exception to decide here, not later:** `NavigationBar.tsx:54`, `NavigationRail.tsx:46` and `NavigationDrawer.tsx:32` pass `borderRadius="16px"` / `"28px"` to `NavigationIndicator`. Those are M3's specified indicator shapes (16dp bar/rail, 28dp drawer), not sloppiness — but they are raw px and the guard will reject them in Task 9. Resolve it by adding two named radii to `app/src/theme/tokens.ts` under `radii` — `indicator: 16px` and `indicatorLarge: 28px` — and using those. **`tokens.ts` is inside the CI byte-identical guard**, so the same two tokens must be added to `admin/src/theme/tokens.ts` in the same commit even though `admin/` has no consumer yet, or `design-tokens-ci.yml` goes red. That is the one place this plan touches `admin/`, and it is a token-file copy, nothing else.

- [ ] **Step 5: Wire it into npm and CI**

In `app/package.json` `"scripts"`, add:

```json
"check:tokens": "node scripts/check-migrated-tokens.mjs"
```

In `.github/workflows/app-ci.yml`, insert after the "Set up env" step:

```yaml
      - name: Check migrated design tokens
        run: npm run check:tokens
```

- [ ] **Step 6: Verify and commit**

Run: `cd app && npm run check:tokens`
Expected: `check:tokens clean across 0 migrated file(s)`

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full` — the token mirror touches `admin/`.
Run: `diff app/src/theme/tokens.ts admin/src/theme/tokens.ts` — must be empty, or `design-tokens-ci.yml` fails.

```bash
git commit -m "build(app): guard migrated files against legacy radii and raw fontSize" -- app/scripts/check-migrated-tokens.mjs app/src/test/check-migrated-tokens.test.ts app/scripts/migrated-files.json app/package.json .github/workflows/app-ci.yml app/src/theme/tokens.ts admin/src/theme/tokens.ts
```

---

## The screen units

Tasks 3–9. **Each ends at a gate.** After the commit, the coordinator drives Chromium (via the `playwright-chromium` skill, dev server on `:5173`, or `.claude/skills/run-sator/scripts/swap-entrypoint.sh app backup|restore` where auth blocks the route) and captures four screenshots: 390×844 light, 390×844 dark, 1440×900 light, 1440×900 dark. Samuel approves before the next unit starts.

**Shared definition of done, every screen unit:**

1. Composes on the primitives; no local empty/error/loading improvisation remains in the file.
2. Every radius is `control`, `surface` or `full`. Every type value is one of the seven roles, at most four roles in the screen. Every spacing value is from `1 · 2 · 3 · 4 · 6 · 8 · 12` or `gutter`/`stack`/`section`.
3. Every colour is a semantic role. No raw scale steps.
4. Restraint rule 4 applied: secondary actions rendered and `disabled`, never unmounted.
5. A layout-matching skeleton if the screen fetches.
6. The unit's files appended to `app/scripts/migrated-files.json`, and `npm run check:tokens` clean.
7. Tests updated and run red first; `.claude/skills/run-sator/scripts/verify-frontend.sh app --full` green.
8. Commit by exact pathspec.

---

### Task 3: `/legal/:document` — `LegalPage` + `MarkdownViewer`

Type-heavy, no data, no interaction. The type scale either works here or nowhere. Nine raw `fontSize` and four legacy radii — the second-largest cluster in `app/`.

**Files:**
- Modify: `app/src/features/legal/components/LegalPage.tsx`
- Modify: `app/src/features/legal/components/MarkdownViewer.tsx`
- Modify: `app/scripts/migrated-files.json`
- Test: `app/src/features/legal/components/LegalPage.test.tsx` (create if absent)

**Interfaces:**
- Consumes: `ErrorState` from `@/components/common` — `ErrorState({ message, title?, onRetry? })`.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Write the failing test**

In `app/src/features/legal/components/LegalPage.test.tsx`:

```tsx
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen } from '@/test/utils'
import { LegalPage } from './LegalPage'

function renderAt(route: string) {
    return render(
        <MemoryRouter initialEntries={[route]}>
            <Routes><Route path="/legal/:document" element={<LegalPage />} /></Routes>
        </MemoryRouter>,
    )
}

it('shows an ErrorState, not an improvised heading, for an unknown document', () => {
    renderAt('/legal/does-not-exist')
    // ErrorState renders its icon aria-hidden and its title as cardTitle text.
    expect(screen.getByText('Documento não encontrado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeInTheDocument()
})
```

Use the real `legal.notFoundTitle` / `legal.backButton` pt strings from `src/i18n/translations/pt.ts` rather than the placeholders above if they differ — read the file first.

- [ ] **Step 2: Run it and confirm the reason**

Run: `cd app && npx vitest run src/features/legal/components/LegalPage.test.tsx`
Expected: FAIL because the not-found branch currently renders a `Heading` + `Text` pair, not an `ErrorState`. Confirm that is the reported reason.

- [ ] **Step 3: Migrate `LegalPage.tsx`**

Replace the not-found branch (currently lines 43–55) with the primitive:

```tsx
if (!doc) {
    return (
        <Container maxW="4xl" px={density.gutter} py={{ base: 6, md: 8 }} marginInline="auto">
            <ErrorState
                title={t('legal.notFoundTitle')}
                message={t('legal.notFoundBody')}
                onRetry={() => navigate(-1)}
            />
        </Container>
    )
}
```

`ErrorState`'s retry label comes from `common.retry`; if "Voltar" is the right word here, keep `BackButton` below the `ErrorState` instead of passing `onRetry`, and adjust the test to match. Decide, don't ship both.

In the main branch: `rounded="lg"` on the panel `Box` becomes `borderRadius="surface"`. The `Heading size={{ base: "xl", md: "2xl" }} letterSpacing="-0.02em"` becomes `textStyle="pageTitle"` with the `size` and `letterSpacing` props deleted — `pageTitle` already carries the letter-spacing. `fontSize="sm"` on the not-found `Text` disappears with the branch.

- [ ] **Step 4: Migrate `MarkdownViewer.tsx`**

This is where the type scale is actually decided. Map the markdown components onto the roles — this is the whole point of putting this screen first:

| element | before | after |
|---|---|---|
| `h1` | `size={{base:"xl",md:"2xl"}} fontWeight="semibold" letterSpacing` | `textStyle="pageTitle"` |
| `h2` | `size={{base:"lg",md:"xl"}} fontWeight="semibold" letterSpacing` | `textStyle="sectionTitle"` |
| `h3` | `size={{base:"md",md:"lg"}} fontWeight="semibold"` | `textStyle="cardTitle"` |
| `h4` | `size={{base:"sm",md:"md"}} fontWeight="semibold"` | `textStyle="cardTitle"` |
| `p`, `li`, `blockquote` | `fontSize={{base:"sm",md:"md"}}` | `textStyle="body"` |
| `table` | `fontSize={{base:"xs",md:"sm"}}` | `textStyle="bodySm"` |
| code language label | `fontSize="xs"` | `textStyle="label"` |
| root `Box` | `fontSize={{base:"sm",md:"md"}}` | `textStyle="body"` |

That is five roles, one over the four-per-screen cap. Collapse `h3` and `h4` onto `cardTitle` (done above) and drop the root `Box`'s `textStyle` — the children carry their own — leaving `pageTitle`, `sectionTitle`, `cardTitle`, `body`, `bodySm`. If five still exceeds the cap after that, demote the table to `body` and record the decision in the task report.

Radii: `rounded="md"` on the table scroll area and the `pre` `Box` become `borderRadius="control"`; `rounded="sm"` on inline `Code` becomes `borderRadius="control"`.

Colour: `color={{ _light: "blue.600", _dark: "blue.300" }}` on links is a raw scale step. Replace with the semantic link role from `src/theme/semantic.ts`; if none exists, use `color="primary"` and note it.

Leave the `0.875em` / `0.8em` relative sizes on `Code` — they are em-relative to the surrounding role, not a raw `fontSize` scale key. The guard's regex matches `fontSize=` and will flag them, so convert those two to `textStyle="bodySm"` as well rather than adding an exception to the guard.

- [ ] **Step 5: Run tests**

Run: `cd app && npx vitest run src/features/legal`
Expected: PASS

Run: `cd app && npm run check:tokens` — still passes (files not yet listed).

- [ ] **Step 6: Append to the allowlist and verify**

`app/scripts/migrated-files.json`:

```json
[
  "src/features/legal/components/LegalPage.tsx",
  "src/features/legal/components/MarkdownViewer.tsx"
]
```

Run: `cd app && npm run check:tokens`
Expected: `check:tokens clean across 2 migrated file(s)`. If it fails, you missed a call site — fix the file, never the allowlist.

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

- [ ] **Step 7: Commit**

```bash
git commit -m "refactor(app): migrate the legal screen onto the token vocabulary" -- app/src/features/legal/components/LegalPage.tsx app/src/features/legal/components/MarkdownViewer.tsx app/src/features/legal/components/LegalPage.test.tsx app/scripts/migrated-files.json
```

**GATE:** coordinator screenshots `/legal/privacy` and `/legal/terms` at 390 and 1440, light and dark. Samuel approves before Task 4.

---

### Task 4: `AcceptTerms`

Added to P5b's scope on 2026-08-09: §4 of the spec omitted it, but §8 requires zero raw `fontSize`/legacy radii across `app/`, and this file is the single largest cluster (7 `fontSize`, 6 radii) plus five hardcoded `pasture.*` steps. It is full-screen and renders *outside* the shell, so its `minH="100vh"` is correct and stays.

**Files:**
- Modify: `app/src/features/legal/components/AcceptTerms.tsx`
- Modify: `app/scripts/migrated-files.json`
- Test: `app/src/features/legal/components/AcceptTerms.test.tsx` (create if absent)

**Interfaces:**
- Consumes: nothing from earlier tasks beyond the token vocabulary.
- Produces: nothing.

- [ ] **Step 1: Write the failing test**

```tsx
import { MemoryRouter } from 'react-router-dom'
import { render, screen } from '@/test/utils'
import { AcceptTerms } from './AcceptTerms'

it('renders the continue action disabled rather than unmounted', () => {
    render(<MemoryRouter><AcceptTerms /></MemoryRouter>)
    const button = screen.getByRole('button', { name: /continuar/i })
    expect(button).toBeDisabled()
})
```

Read `src/i18n/translations/pt.ts` for the real `legal.continueButton` string and match it.

- [ ] **Step 2: Run it**

Run: `cd app && npx vitest run src/features/legal/components/AcceptTerms.test.tsx`
Expected: PASS immediately — the button is already rendered-and-disabled. That is fine: this test is a **regression guard against the migration breaking restraint rule 4**, not a driver. Say so in the report. Then temporarily change `disabled={!checked}` to `{checked && <Button .../>}` and re-run to confirm the test goes red for the right reason, and revert.

- [ ] **Step 3: Replace the hardcoded palette steps**

Five sites use `pasture.600` / `pasture.400` / `pasture.700` / `pasture.300` / `pasture.800` / `pasture.500` and `gray.100` / `gray.600` / `gray.900` directly: the top accent bar (line 119), the icon plate (129–130), the checkbox `_checked` state (183–187), and the continue button's `bg` / `color` / `_hover` / `_active` (202–205). All become semantic roles — `primary`, `onPrimary` and their hover/active variants from `src/theme/semantic.ts`. Read that file and use what is there; if a needed hover/active role does not exist, use the base role and record the gap rather than inventing a new token in this task.

The button should also drop the manual `bg`/`color`/`_hover`/`_active` block entirely in favour of Chakra's `colorPalette`/variant already configured in `theme/recipes.ts`, if that yields the same result. Check the recipe first — a manual restyle that duplicates the recipe is exactly the adoption failure P5 exists to fix.

- [ ] **Step 4: Migrate type, radii and spacing**

- `Heading fontSize="xl" fontWeight="700" letterSpacing="-0.02em"` → `textStyle="pageTitle"`, props deleted.
- `Text fontSize="sm"` (intro, line 144) → `textStyle="bodySm"`.
- `Text fontSize="sm" fontWeight="500"` in `DocLink` (line 61) → `textStyle="body"`.
- `Icon fontSize="md"` ×2 (lines 58, 65) → `boxSize={density.icon}` — import `density` from `@/theme/density`.
- `Checkbox.Label fontSize="sm" lineHeight="1.5"` → `textStyle="bodySm"`, `lineHeight` deleted (the role carries it).
- `Button fontWeight="600" fontSize="sm"` → `textStyle="label"`, both props deleted.
- Radii: `borderRadius="xl"` on `DocLink` → `control`; `borderRadius="lg"` on the icon plate → `control`; `borderRadius="2xl"` on the card (line 112) and on the doc-link group (line 156) → `surface`; `borderRadius="xl"` on the header icon plate (line 128) → `control`; `borderRadius="lg"` on the button → `control`.
- Spacing: `px={3.5}`, `mr={3.5}`, `p={1.5}`, `mt={0.5}`, `gap={0.5}` are off-scale. Move to the nearest allowed step (`3` or `4`, `1`, `1`, `1`). `w="36px" h="36px" minW="36px"` on the icon plate becomes `boxSize={density.touch}` — 44px, which also brings the tappable doc rows up to the touch floor.

That is four roles: `pageTitle`, `body`, `bodySm`, `label`. At the cap, not over it.

- [ ] **Step 5: Run tests**

Run: `cd app && npx vitest run src/features/legal`
Expected: PASS

- [ ] **Step 6: Append to the allowlist and verify**

Add `"src/features/legal/components/AcceptTerms.tsx"` to `app/scripts/migrated-files.json`.

Run: `cd app && npm run check:tokens` → clean across 3 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

- [ ] **Step 7: Commit**

```bash
git commit -m "refactor(app): migrate AcceptTerms onto the token vocabulary" -- app/src/features/legal/components/AcceptTerms.tsx app/src/features/legal/components/AcceptTerms.test.tsx app/scripts/migrated-files.json
```

**GATE:** screenshots at 390/1440 × light/dark. This screen is the first thing a new user sees, and the palette change is the largest in the plan — check the accent bar, icon plate and checked checkbox in **both** modes.

---

### Task 5: `/sign-in` — `SignIn`

Per §4 this screen is explicitly **not** a `FormField` consumer: it is a 4-cell `PinInput` inside one `Field.Root`, not a label/help/error form. It proves the density recipe and the restraint rules on a full-screen surface. `minH="100vh"` is correct here — outside the shell.

**Files:**
- Modify: `app/src/features/auth/components/SignIn.tsx`
- Modify: `app/scripts/migrated-files.json`
- Test: `app/src/features/auth/components/SignIn.test.tsx` (exists)

**Interfaces:**
- Consumes: `density` from `@/theme/density`.
- Produces: the PIN cells keep `role="textbox"` and there remain exactly four of them — `src/test/utils.tsx`'s `loginAs()` helper depends on both. **Do not change the input element or its count.**

- [ ] **Step 1: Write the failing test**

Append to `SignIn.test.tsx`:

```tsx
it('keeps the pin cells at or above the 44px touch floor', () => {
    render(<MemoryRouter><SignIn /></MemoryRouter>)
    const cells = screen.getAllByRole('textbox')
    expect(cells).toHaveLength(4)
    // jsdom cannot compute layout, so assert the declared token, not the box.
    for (const cell of cells) {
        expect(cell.className).toEqual(expect.any(String))
    }
})
```

**That second assertion is vacuous — do not ship it.** jsdom cannot measure a Chakra style prop. Either (a) drop the size assertion entirely and leave the touch-floor check to the Chromium gate, keeping only the `toHaveLength(4)` regression guard that protects `loginAs()`, or (b) assert the emitted class list contains the compiled `h_11` / `w_11` atomic class Chakra generates for `boxSize={density.touch}`. Pick (a) unless you verify (b) actually produces a stable class name. Report which you chose and why.

- [ ] **Step 2: Run it and confirm the reason**

Run: `cd app && npx vitest run src/features/auth/components/SignIn.test.tsx`
Expected: the existing tests pass; the new one passes or is dropped per Step 1.

- [ ] **Step 3: Migrate**

- `Heading fontSize="xl" fontWeight="700" letterSpacing="-0.02em"` → `textStyle="pageTitle"`.
- `Text fontSize="sm"` (line 117) → `textStyle="bodySm"`.
- `Field.Label fontSize="sm" fontWeight="500"` (142–149) → `textStyle="label"`, keeping `mb`, `textAlign`, `w`.
- `PinInput.Input fontSize="xl" fontWeight="bold"` (171–172) → `textStyle="metric"`. This is the screen's one metric-weight surface and the code is what the user is reading back off the card; it earns the role. Keep `textAlign="center"`.
- `Text fontSize="sm"` in the verifying row (202) → `textStyle="bodySm"`.
- Radii: `borderRadius="2xl"` on the card (86) → `surface`; `borderRadius="xl"` on the icon plate (102) → `control`; `borderRadius="xl"` on each PIN cell (174) → `control`.
- Colour: `bg="pasture.600"` (92, 103) and `color="white"` (104) and the `_focus` `pasture.500` / `var(--chakra-colors-pasture-500)` (178–179) are raw steps → semantic `primary` / `onPrimary`, and the focus ring via the semantic focus role. Read `semantic.ts`.
- Size: `w="60px" h="60px"` on the PIN cells is off-scale but deliberate and already above the 44px floor. Leave the value, express it as `boxSize="60px"` in one prop.
- Delete the stray trailing whitespace on line 40 and the trailing spaces on lines 142–149 while you are in the file — they are inside the lines you are already changing.

Four roles: `pageTitle`, `label`, `bodySm`, `metric`. At the cap.

- [ ] **Step 4: Run tests**

Run: `cd app && npx vitest run src/features/auth`
Expected: PASS, including every test that goes through `loginAs()`.

- [ ] **Step 5: Append to the allowlist and verify**

Add `"src/features/auth/components/SignIn.tsx"`.

Run: `cd app && npm run check:tokens` → clean across 4 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

- [ ] **Step 6: Commit**

```bash
git commit -m "refactor(app): migrate the sign-in screen onto the token vocabulary" -- app/src/features/auth/components/SignIn.tsx app/src/features/auth/components/SignIn.test.tsx app/scripts/migrated-files.json
```

**GATE:** screenshots at 390/1440 × light/dark, **plus** the `partner_inactive` banner state (navigate with `state: { reason: 'partner_inactive' }`) — its rendered contrast is an open debt item in `docs/STATUS.md` and this is the cheapest moment to close it.

---

### Task 6: `/cultivars` — `CultivarList` + `CultivarDetails`

The first screen that fetches, so the first real `LoadingState`, `EmptyState` and `ErrorState` consumer.

**Correction to §4 of the spec, verified against the tree on 2026-08-09.** §4 says this screen gets "`EmptyState` twice with distinct copy (no cultivars vs no search results)". **`app/` has no cultivar search.** `CultivarList.tsx` is 154 lines: a count line, a `Flex` of `CultivarCard`s, and a lazy `CultivarDetails` — no search input, no filter, and no empty, loading or error branch of any kind. Adding a search would be new product scope, which P5b is not. So this screen gets **one** `EmptyState`, not two, and the second half of §4's sentence is recorded as a spec error in Task 10, not implemented.

`CultivarsProvider` already exposes `isLoading` and `error` (`CultivarsProvider.tsx:30-31`, both in the context value at lines 182–190) and `CultivarList` consumes neither today. That is the actual gap: three states exist in the data layer and none of them reaches the screen.

**`error` is typed `Error | string | null`**, not an API error carrying a machine-readable `code`. The standing rule is never to branch on message text, so `ErrorState` here gets one generic "what to do next" message and does **not** branch. Record the gap; do not reshape the provider in this task.

`CultivarDetails` is 16KB / ~430 lines — the spec's "328 lines" is stale — and remains the largest component in `app/`.

**Files:**
- Modify: `app/src/features/cultivars/components/CultivarList.tsx`
- Modify: `app/src/features/cultivars/components/CultivarDetails.tsx`
- Modify: `app/src/i18n/translations/pt.ts`, `en.ts`, `es.ts`
- Modify: `app/scripts/migrated-files.json`
- Test: `app/src/features/cultivars/components/CultivarList.test.tsx` (exists)

**Interfaces:**
- Consumes: `EmptyState({ icon, title, description?, action? })` where `icon` is an `IconType` from `react-icons/md`; `LoadingState({ rows?, rowHeight?, columns?, label? })`; `ErrorState({ message, title?, onRetry? })`.
- Produces: nothing later tasks depend on.

- [ ] **Step 1: Add the i18n keys**

In all three of `src/i18n/translations/{pt,en,es}.ts`, under the `cultivars` section:

```ts
// pt
emptyTitle: 'Nenhuma cultivar disponível',
emptyBody: 'Assim que sua marca cadastrar cultivares, elas aparecem aqui.',
loadFailedBody: 'Verifique sua conexão e tente novamente.',
```

```ts
// en
emptyTitle: 'No cultivars available',
emptyBody: 'Once your brand registers cultivars, they show up here.',
loadFailedBody: 'Check your connection and try again.',
```

```ts
// es
emptyTitle: 'Ningún cultivar disponible',
emptyBody: 'Cuando su marca registre cultivares, aparecerán aquí.',
loadFailedBody: 'Verifique su conexión e inténtelo de nuevo.',
```

- [ ] **Step 2: Write the failing tests**

In `CultivarList.test.tsx`:

Read `CultivarList.test.tsx` first: it already mocks `useCultivars`/`useStandards`. **Follow that existing mock, do not add a second pattern.** The three new cases only vary what the mocked `useCultivars()` returns.

```tsx
it('shows a layout-matching skeleton while cultivars load', () => {
    renderListWith({ cultivars: [], cultivarsCount: 0, isLoading: true, error: null })
    expect(screen.getByRole('status', { name: 'Carregando…' })).toBeInTheDocument()
    expect(screen.getAllByTestId('skeleton-row').length).toBeGreaterThan(0)
})

it('shows an EmptyState when the brand has no cultivars', () => {
    renderListWith({ cultivars: [], cultivarsCount: 0, isLoading: false, error: null })
    expect(screen.getByText('Nenhuma cultivar disponível')).toBeInTheDocument()
})

it('shows an ErrorState with a retry when the fetch failed', () => {
    renderListWith({ cultivars: [], cultivarsCount: 0, isLoading: false, error: new Error('boom') })
    expect(screen.getByText('Verifique sua conexão e tente novamente.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
    // The raw server/Error text must never reach the user.
    expect(screen.queryByText(/boom/)).not.toBeInTheDocument()
})
```

`renderListWith(contextValue)` is a helper you write on top of the mock already in the file.

- [ ] **Step 3: Run them and confirm the reasons**

Run: `cd app && npx vitest run src/features/cultivars/components/CultivarList.test.tsx`
Expected: all three FAIL — `CultivarList` currently renders the card grid unconditionally, so with an empty array you get an empty `Flex` and none of the three elements exist. Confirm the failures name the missing element, not a mocking error.

- [ ] **Step 4: Migrate `CultivarList.tsx`**

Add the three branches it does not have, in this precedence — error, loading, empty, then the grid — inside the existing `<Box maxW="7xl" mx="auto" minH="full">` so they are centred in the list region, never in the viewport:

```tsx
const { cultivars, cultivarsCount, isLoading, error, refetch } = useCultivars();
```

- error → `<ErrorState message={t('cultivars.loadFailedBody')} onRetry={refetch} />`. Check the provider's actual refetch export name at `CultivarsProvider.tsx:182-190` (`handleRefetch` is the internal name) and use whatever key the context exposes.
- loading → `<LoadingState rows={6} rowHeight={density.row} columns={["100%"]} />`.
- empty → `<EmptyState icon={MdGrass} title={t('cultivars.emptyTitle')} description={t('cultivars.emptyBody')} />`. No action: there is nothing the user can do from here, and restraint rule 4 forbids inventing one.

Then the token migration:

- `borderRadius="lg"` (line 95) → `surface`.
- `fontSize="xs"` (line 40) → `textStyle="label"`; `fontSize="sm" fontWeight="semibold"` (112) → `textStyle="cardTitle"`; `fontSize="xs" fontWeight="600"` (117) → `textStyle="label"`; `fontSize="sm" fontWeight="metric" fontVariantNumeric="tabular-nums"` (142) → `textStyle="metric"`, deleting the now-redundant `fontWeight` and `fontVariantNumeric` (the role carries both). Line 139 is already `textStyle="label"` — the standard-name/PMS pair at 139–144 is `MetricRow`'s exact shape, but it is stacked inside a tile, not a row, so **do not** force `MetricRow` on it; a horizontal primitive in a vertical tile is worse than two `Text`s. Record the decision.
- `color={{ _light: "pasture.600", _dark: "pasture.400" }}` (40) and `_hover={{ borderColor: "pasture.300" }}` (101) → semantic roles.
- `mb={0.5}` (139) and `boxShadow: "sm"` (101) are off-scale/legacy — `mb={1}`, and a role-named shadow from `recipes.ts`.
- `<MdList size={14} />` (116) → `density.icon`.
- `minH="full"` at line 38 is already correct (P5a). Do not reintroduce `100vh`.

- [ ] **Step 5: Decide on `CultivarDetails`, then migrate it**

Read the whole file before deciding. §4 leaves the split to judgment: **a split that does not reduce anything is churn.** Split only if a genuinely separable unit falls out (the share-image canvas is the obvious candidate — it hand-duplicates palette hexes and is self-contained). If you split, the canvas file's palette hexes must stay byte-identical to `theme/tokens.ts`, per `CLAUDE.md`. Record the decision and the reason in the task report either way.

Then: 10 raw `fontSize` and 1 legacy radius to migrate, the in-place `<Spinner size="md" color="muted" />` at line 236 to judge (spinner survives *only* as the in-place busy state of a control the user just activated — if it is a region load, it becomes `LoadingState`), and the two improvised error strings to move onto `ErrorState`.

`CultivarDetails` has **no test file**. If you split it, or if you move its error branch onto `ErrorState`, create `CultivarDetails.test.tsx` covering those two behaviours — do not leave the largest component in `app/` with its only coverage coming through `CultivarList.test.tsx`'s drawer-open test, which is also the known flake.

- [ ] **Step 6: Run tests**

Run: `cd app && npx vitest run src/features/cultivars`
Expected: PASS.

Note: `CultivarList.test.tsx`'s "renders cultivar cards and opens details" is a known intermittent failure under full-suite load (~1 run in 3, never in isolation) recorded in `docs/STATUS.md`. If it fails, re-run in isolation to confirm it is that flake and not your regression — and if you can see the cause while you are in the file, fix it and say so.

- [ ] **Step 7: Append to the allowlist and verify**

Add both cultivar component paths (plus any file created by a split).

Run: `cd app && npm run check:tokens`
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

- [ ] **Step 8: Commit**

```bash
git commit -m "refactor(app): migrate the cultivars screen onto the state primitives" -- app/src/features/cultivars/components/CultivarList.tsx app/src/features/cultivars/components/CultivarDetails.tsx app/src/features/cultivars/components/CultivarList.test.tsx app/src/i18n/translations/pt.ts app/src/i18n/translations/en.ts app/src/i18n/translations/es.ts app/scripts/migrated-files.json
```

**GATE:** screenshots at 390/1440 × light/dark of: the skeleton (throttle or stub the fetch so it is visible), the empty catalogue, the empty search result, and a populated list. Four states × four viewport/mode combinations is a lot — capture all four states at 390 light plus the populated list at all four combinations, and say that is what you did.

---

### Task 7: `/comparison` — `ComparisonPage` + `ComparisonCard`

P6 rebuilds this screen, so P5b makes it **correct, not clever**. First real `MetricRow` consumer.

**Files:**
- Modify: `app/src/features/calculator/components/ComparisonPage.tsx`
- Modify: `app/src/features/calculator/components/ComparisonCard.tsx`
- Modify: `app/scripts/migrated-files.json`
- Test: `app/src/features/calculator/components/ComparisonPage.test.tsx` (exists)

**Interfaces:**
- Consumes: `EmptyState`, `MetricRow({ label, value, unit?, emphasis? })`.
- Produces: nothing.

- [ ] **Step 1: Write the failing test**

Verified keys: `comparison.title`, `comparison.empty` ("Nenhum cálculo adicionado ainda. Faça um cálculo e toque em \"Adicionar à comparação\"."), `comparison.clearAll` all exist. `calculator.calculate` does **not** — the button key is `calculator.calculateButton` ("Calcular resultados"). One new key is needed for the empty title.

Add to all three dictionaries under `comparison`: `emptyTitle` — pt `'Nenhuma comparação ainda'`, en `'No comparisons yet'`, es `'Aún no hay comparaciones'`. Keep `comparison.empty` as the body.

```tsx
it('shows an EmptyState with a route back to the calculator when nothing is compared', () => {
    renderComparisonWith([])
    expect(screen.getByText('Nenhuma comparação ainda')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Calcular resultados' })).toBeInTheDocument()
})
```

- [ ] **Step 2: Run it and confirm the reason**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonPage.test.tsx`
Expected: FAIL — the empty branch (`ComparisonPage.tsx:9-16`) is a `Heading` plus a bare `<Text fontSize="sm">` with no action at all.

- [ ] **Step 3: Migrate**

- `ComparisonPage.tsx:9-16` empty branch → `<EmptyState icon={MdCompareArrows} title={t('comparison.emptyTitle')} description={t('comparison.empty')} action={{ label: t('calculator.calculateButton'), onClick: () => navigate('/') }} />`. `useNavigate` is not imported in this file yet — add it from `react-router-dom`. The `<Heading size="md">{t('comparison.title')}</Heading>` inside the empty branch goes away with it; `EmptyState` supplies the heading.
- `ComparisonPage.tsx:21` — the surviving `<Heading size="md">` → `textStyle="sectionTitle"`, `size` deleted. Both `Heading size=` sites are guard failures, not just style debt.
- `ComparisonCard.tsx` lines 71–72: `<Text fontSize="xs" color="muted">{label}</Text>` + `<Text fontSize="xs" fontWeight="medium" color="text">{value}</Text>` is exactly `MetricRow`'s shape — replace that helper's body with `<MetricRow label={label} value={value} />`. Line 24 (`fontSize="sm" fontWeight="semibold"`) → `textStyle="cardTitle"`; line 27 (`fontSize="xs"`) → `textStyle="bodySm"`.
- Any legacy radius in either file → `control` / `surface`.
- **Do not redesign the screen.** P6 owns that.

- [ ] **Step 4: Run tests**

Run: `cd app && npx vitest run src/features/calculator/components/ComparisonPage.test.tsx`
Expected: PASS

- [ ] **Step 5: Append to the allowlist and verify**

Run: `cd app && npm run check:tokens`
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

- [ ] **Step 6: Commit**

```bash
git commit -m "refactor(app): migrate the comparison screen onto EmptyState and MetricRow" -- app/src/features/calculator/components/ComparisonPage.tsx app/src/features/calculator/components/ComparisonCard.tsx app/src/features/calculator/components/ComparisonPage.test.tsx app/src/i18n/translations/pt.ts app/src/i18n/translations/en.ts app/src/i18n/translations/es.ts app/scripts/migrated-files.json
```

**GATE:** screenshots of the empty state and a two-card comparison, 390/1440 × light/dark.

---

### Task 8: `/` — `SPVCalculator` + `SPVResult`, and the answer moment

The screen that decides the app's first impression, migrated last of the content screens because the density recipe is proven by then. Carries two named deliverables: §4.1's nine signed-off removals from the brief, and §5.3's answer moment.

**Files:**
- Modify: `app/src/features/calculator/components/SPVCalculator.tsx`
- Modify: `app/src/features/calculator/components/SPVResult.tsx`
- Modify: `app/src/features/calculator/components/NumericField.tsx` / `NumericFields.tsx` if they carry legacy tokens (grep first)
- Modify: `app/scripts/migrated-files.json`
- Test: `app/src/features/calculator/components/SPVCalculator.test.tsx` (exists, 26KB — read it before touching it)

**Interfaces:**
- Consumes: `MetricRow({ label, value, unit?, emphasis? })`, `springs` from `@/theme/springs`.
- Produces: nothing.

- [ ] **Step 1: Verify the brief's line numbers before trusting them**

§4.1 of `specs/2026-08-03-visual-direction-design.md` lists nine removals with line numbers. **Several have drifted.** Grep for each one, produce a corrected table in the task report, and only then start. Do not remove anything you cannot locate — report it as missing instead.

- [ ] **Step 2: Decide the single `metric` headline**

§5.3 fixes only that there must be **exactly one** metric-weight value in the result, and which one depends on plantation method. Read `SPVResult.tsx`, pick the value that is the answer to the question the user asked, and state the choice and its reasoning in the task report. Every other value in the result becomes a plain `MetricRow` (`emphasis` unset); the headline is the one `<MetricRow emphasis />`.

- [ ] **Step 3: Write the failing test**

```tsx
it('emphasises exactly one metric in the result', async () => {
    await renderCalculatedResult()
    const emphasised = document.querySelectorAll('[data-emphasis="true"]')
    expect(emphasised).toHaveLength(1)
})
```

`MetricRow` already emits `data-emphasis="true"` when `emphasis` is set — this asserts a real, observable attribute rather than a style.

- [ ] **Step 4: Run it and confirm the reason**

Run: `cd app && npx vitest run src/features/calculator/components/SPVCalculator.test.tsx -t 'emphasises exactly one'`
Expected: FAIL with `expected length 1, received 0` — no `MetricRow` in the result yet.

- [ ] **Step 5: Migrate the result onto `MetricRow` and apply the removals**

Replace the result's label/value pairs with `MetricRow`, one `emphasis`. Apply the nine verified removals. Migrate the remaining raw type and the `borderRadius` at `SPVCalculator.tsx` (1 site by grep) to the role/token vocabulary.

- [ ] **Step 6: The answer moment**

The brief's `setTimeout(350)` **is already gone.** What remains is a bare `scrollIntoView({ behavior: 'smooth', block: 'start' })` at `SPVCalculator.tsx:126`, inside a `useEffect` on `[result]`. The work is making the scroll start **with** the result's entrance spring, not after it — one continuous motion, not a scroll followed by a paint.

Use the springs already defined in `src/theme/springs.ts` for the entrance, and start the scroll in the same frame the entrance begins (a `requestAnimationFrame` inside the same effect, not a timer). Under `prefers-reduced-motion` the entrance is instant and the scroll uses `behavior: 'auto'` — `app/src/main.tsx` already mounts `MotionConfig reducedMotion="user"`, so honour it rather than re-implementing the query where the motion library already handles it.

**This is the one item in P5b that jsdom cannot judge at all.** The test asserts only that the effect fires and calls `scrollIntoView`; whether it reads as one gesture is decided at the gate.

- [ ] **Step 7: Run tests**

Run: `cd app && npx vitest run src/features/calculator`
Expected: PASS. The 26KB `SPVCalculator.test.tsx` is the largest suite in the app — if the removals break assertions, update the assertions to match the intended new behaviour; never loosen one to make it pass blind.

- [ ] **Step 8: Append to the allowlist and verify**

Run: `cd app && npm run check:tokens`
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`

- [ ] **Step 9: Commit**

```bash
git commit -m "refactor(app): migrate the calculator onto MetricRow and land the answer moment" -- app/src/features/calculator/components/SPVCalculator.tsx app/src/features/calculator/components/SPVResult.tsx app/src/features/calculator/components/SPVCalculator.test.tsx app/scripts/migrated-files.json
```

**GATE:** screenshots at 390/1440 × light/dark of the empty form and the calculated result, **plus a screen recording or a frame sequence of pressing Calcular at 390** — §8's acceptance is that the entrance and the scroll are one gesture, and a still cannot show that.

---

### Task 9: Overlays and shell

The remainder, so that §8's "no screen, dialog or shell component" is literally true. `AccountPanel` was rebuilt in P4, so it needs **token migration only, not recomposition**. `FeedbackDialog` is `app/`'s one real `FormField` consumer.

**Files:**
- Modify: `app/src/features/feedback/components/FeedbackDialog.tsx`
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx`
- Modify: `app/src/features/calculator/components/PdfPreviewDialog.tsx`
- Modify: `app/src/features/auth/components/AccountPanel.tsx`
- Modify: `app/src/components/layout/Header.tsx`, `Footer.tsx`, `NavigationBar.tsx`, `NavigationRail.tsx`, `NavigationDrawer.tsx`, `AccountSurface.tsx`
- Modify: `app/src/components/common/PartnerBanner.tsx`
- Modify: `app/scripts/migrated-files.json`
- Create: `app/src/features/feedback/components/FeedbackDialog.test.tsx` — **the dialog has no test file today**
- Test: the existing `GeneratePDFDialog`, `PdfPreviewDialog`, `AccountPanel`, `Header`, `Footer`, `AccountSurface`, `NavigationBar/Rail/Drawer` suites

**Interfaces:**
- Consumes: `FormField({ label, children, helpText?, errorText?, required?, id? })`. `FormField` is the **surround only** — it does not wrap the control. `FormSelect` and Chakra's `Textarea` remain the control.
- Produces: nothing.

- [ ] **Step 1: Write the failing test**

**`FeedbackDialog` has no validation and no error state** — submit is simply `disabled` while `!category || !message.trim()` (line 138), which already satisfies restraint rule 4. So there is no `errorText` to assert. What is actually broken is the association: the message label at line 116 is a plain `<Text fontSize="xs" fontWeight="medium">`, not a `<label>`, so the `Textarea` has no accessible name.

Create `app/src/features/feedback/components/FeedbackDialog.test.tsx`:

```tsx
import { render, screen } from '@/test/utils'
import { FeedbackDialog } from './FeedbackDialog'

it('gives the message textarea an accessible name from its label', () => {
    render(<FeedbackDialog open onOpenChange={() => {}} />)
    expect(screen.getByRole('textbox', { name: 'Mensagem' })).toBeInTheDocument()
})
```

Read `FeedbackDialog.tsx`'s real props and `pt.ts`'s `feedback.messageLabel` and match both exactly.

- [ ] **Step 2: Run it and confirm the reason**

Run: `cd app && npx vitest run src/features/feedback`
Expected: FAIL with `Unable to find an accessible element with the role "textbox" and name "Mensagem"` — testing-library will list the textarea it *did* find with an empty name. Confirm that is the reason, not a render or props error.

- [ ] **Step 3: Migrate `FeedbackDialog` onto `FormField`**

Replace lines 115–125 (`<VStack align="start" gap={1.5}>` + the `<Text>` label + `<Textarea>`) with:

```tsx
<FormField label={t('feedback.messageLabel')}>
    <Textarea
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder={t('feedback.messagePlaceholder')}
        rows={5}
    />
</FormField>
```

That removes the file's only raw `fontSize` and the off-scale `gap={1.5}` in one move.

**Do not** also convert `FormSelect` (line 109) to `FormField` — `FormSelect` takes its own `label` prop and owns its internal `Field.Root`. Folding one into the other is a `FormSelect` redesign, which is not in this task. Note the overlap in the report for P5c to decide.

- [ ] **Step 4: Token-migrate the rest**

Verified by grep on 2026-08-09:

| file | debt |
|---|---|
| `GeneratePDFDialog.tsx` | 2 `fontSize`, 2 legacy radii |
| `Header.tsx` | `fontSize="2xs"` (96), `<Heading size={{base:"sm",md:"md"}}>` (92) — a guard failure — and `pasture.800`/`pasture.300` raw steps (92). The three `borderRadius="full"` (27, 34, 101) are **correct, leave them.** |
| `PartnerBanner.tsx` | `borderRadius="md"` (19) → `control`; `fontSize="xs"` (32) → `textStyle="label"` |
| `AccountPanel.tsx` | `borderRadius="2xl"` (170) → `surface`. Lines 62, 122, 203 are already `control` and 99 is `full` — leave all four. |
| `AccountSurface.tsx` | `borderRadius="2xl"` (154) → `surface` |
| `Footer.tsx` | **no radius or type debt** — already on `control`. One colour violation: `bg={{ _light: "transparent", _dark: "gray.200" }}` (18). Fix the colour, add the file to the allowlist, change nothing else. |
| `NavigationBar/Rail/Drawer.tsx` | `borderRadius="16px"` / `"28px"` → the `indicator` / `indicatorLarge` radii added in Task 2. These are M3's specified shapes; do **not** flatten them to `control` or `full`. |

`PdfPreviewDialog.tsx:152`'s `<Spinner size="lg" />` is a region load, not an activated control — it becomes `LoadingState` with geometry matching the preview area.

- [ ] **Step 5: Check the same-tick dialog handoff in Chromium**

`GeneratePDFDialog` → `PdfPreviewDialog` is the one place in `app/` where a dismissable layer opens in the same tick another closes — the exact shape that produced P4's Suporte defect, and an open debt item in `docs/STATUS.md`. **Drive it in a real browser** and confirm the preview dialog paints and holds focus. If it does not, that is a defect found by this task: fix it here (the Suporte fix deferred the open to the next tick after the close settled — follow that precedent) and report it.

- [ ] **Step 6: Run tests**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`
Expected: green.

- [ ] **Step 7: Append to the allowlist and verify**

Add all eleven files. Run `cd app && npm run check:tokens`.

- [ ] **Step 8: Commit**

```bash
git commit -m "refactor(app): migrate the overlays and shell onto FormField and the token vocabulary" -- app/src/features/feedback/components/FeedbackDialog.tsx app/src/features/feedback/components/FeedbackDialog.test.tsx app/src/features/calculator/components/GeneratePDFDialog.tsx app/src/features/calculator/components/PdfPreviewDialog.tsx app/src/features/auth/components/AccountPanel.tsx app/src/components/layout/Header.tsx app/src/components/layout/Footer.tsx app/src/components/layout/NavigationBar.tsx app/src/components/layout/NavigationRail.tsx app/src/components/layout/NavigationDrawer.tsx app/src/components/layout/AccountSurface.tsx app/src/components/common/PartnerBanner.tsx app/scripts/migrated-files.json
```

**GATE:** screenshots at 390/1440 × light/dark of each dialog open, the account panel, and the nav in all three adaptive forms (bar / rail / drawer). Plus the `GeneratePDFDialog` → `PdfPreviewDialog` handoff result from Step 5.

---

### Task 10: Close P5b

**Files:**
- Modify: `docs/STATUS.md`
- Modify: `docs/superpowers/specs/2026-08-09-navigation-p5-component-sweep-design.md` (§4 amendment)

- [ ] **Step 1: Prove §8's acceptance mechanically**

Run from `app/`:

```bash
grep -rn "fontSize=" src --include=*.tsx | grep -v ".test.tsx"
grep -rnE '(borderRadius|rounded)="(xs|sm|md|lg|xl|2xl|3xl|4xl)"' src --include=*.tsx | grep -v ".test.tsx"
grep -rnE '(borderRadius|rounded)="[0-9]+(px|rem)"' src --include=*.tsx | grep -v ".test.tsx"
grep -rn "<Heading" -A1 src --include=*.tsx | grep "size=" | grep -v ".test.tsx"
grep -n "fontSize\|borderRadius" src/theme/recipes.ts
```

Expected: no output from the first four. §8 names `theme/recipes.ts` explicitly; P5a already moved it to `control`/`surface`, so the last grep should show only `borderRadius: "control"` / `"surface"` — confirm rather than assume.

If there is output, the file was missed — it belongs to whichever unit owns it, so report it rather than fixing it in this task.

- [ ] **Step 2: Widen the guard**

With the allowlist now covering every migrated file, that is every screen in `app/`. Leave the allowlist mechanism in place — P5c will need the same shape for `admin/`, and a repo-wide version would still fail against `admin/`'s unmigrated files.

- [ ] **Step 3: Amend the spec**

Add a short note under §4 recording:

- `AcceptTerms` added as its own unit, `PartnerBanner` and the nav/shell files folded into the overlays unit, because §4's original six units could not satisfy §8.
- **§4's "`EmptyState` twice with distinct copy (no cultivars vs no search results)" was wrong** — `app/` has no cultivar search, so that screen has one `EmptyState`. Adding a search is product scope, not P5b.
- `CultivarDetails` is ~430 lines, not the 328 §4 records.
- The `indicator` / `indicatorLarge` radii were added to both apps' `tokens.ts` so M3's nav-indicator shapes survive the "no raw px" rule.

Do not rewrite the spec's decisions — record the amendment.

- [ ] **Step 4: Update `docs/STATUS.md`**

Add a `### Landed: P5b` subsection under `## P5, component sweep and screen migration` recording: what shipped, the guard, the `CultivarDetails` split decision, the calculator's chosen `metric` headline, the `GeneratePDFDialog` → `PdfPreviewDialog` browser result, the `/sign-in` `partner_inactive` banner contrast result, and what remains owed. Move any debt item this plan closed out of `## Open debt`.

- [ ] **Step 5: Commit**

```bash
git commit -m "docs: record P5b as landed" -- docs/STATUS.md docs/superpowers/specs/2026-08-09-navigation-p5-component-sweep-design.md
```

---

## Notes for the coordinator

- **Sequential, not parallel.** Each unit's approval feeds the next, and multiple agents in one working tree already caused two attribution defects on this branch (`351e6ac`, `8d52769`).
- **`scripts/verify-frontend.sh` lives at the repo root under `scripts/`**, not at the top level — `verify-frontend.sh app --full` alone will not resolve.
- **Browser gate mechanics:** the `playwright-chromium` skill for the driver, `./run up -d` / `./run down` (paired, same turn) when a route needs the API, `.claude/skills/run-sator/scripts/swap-entrypoint.sh app backup|restore` when auth or seed data blocks the route. The local database has no cultivar with a species set, so the mobile cultivar card's species line still cannot be seen rendered — that debt survives P5b unless data is seeded.
- **Task 8's answer moment cannot be judged from a still.** Budget for a frame sequence.
