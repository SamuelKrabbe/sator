# P5c — `admin/` screen migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate every screen, dialog and shell component in `admin/` onto the four P5a primitives and the P2/P2.5 token vocabulary, so no file in `admin/` renders a raw `fontSize`, a Chakra radius key or a hand-picked palette step.

**Architecture:** Four enabling tasks (test harness, guard port, colour role, recipe debt), then nine screen-sized units executed strictly one at a time. Each unit is a self-contained commit: compose on the primitives, replace raw type and radii with the seven `textStyle` roles and `control`/`surface`/`full`, replace hand-picked `pasture.*`/`gray.*` steps with semantic roles, update tests, append the migrated files to the guard's allowlist. Between units the coordinator takes four Chromium screenshots (390×800 and 1440×900, light and dark) and Samuel approves before the next unit starts. Rejecting a unit revises that unit only — nothing downstream is built on it.

**Tech Stack:** Vite + React 19 + TypeScript + Chakra UI 3.36.1 (pinned, no caret), `react-icons/md`, vitest + @testing-library/react (jsdom), Playwright/Chromium for the visual gate.

## Global Constraints

Every task's requirements implicitly include this section.

- **Spec:** `docs/superpowers/specs/2026-08-09-navigation-p5-component-sweep-design.md`, §9 in particular, written 2026-08-14. Its brief is `specs/2026-08-03-visual-direction-design.md`. Where the two disagree, the P5 spec wins.
- **Scope:** `admin/` only, with three named exceptions where a guarded or shared file forces both apps to move together: Task 3 (`semantic.ts` rename plus its `app/` call sites) and Task 4 (`recipes.ts` in both apps). No other `app/` file is touched in this plan.
- **Radii:** every radius in a migrated file is `control` (8px), `surface` (14px) or `full`, or the `indicator`/`indicatorLarge` pair where a nav indicator needs it. No `sm` / `md` / `lg` / `xl` / `2xl` / `3xl`, no raw px.
- **Type:** every type value is one of the seven roles — `pageTitle`, `sectionTitle`, `cardTitle`, `body`, `bodySm`, `label`, `metric` — applied via `textStyle`. **At most four roles per screen.** No `fontSize`, no `<Heading size>`, no `fontWeight` or `letterSpacing` outside a role.
  - `admin/` has no metric surface. `metric` has **no** consumer here and must not gain one.
  - **A modal overlay — dialog or drawer — counts as its own surface with its own four-role budget,** separate from the screen that hosts it. Decided against P5b Task 6. It does not extend to non-modal surfaces sharing the viewport.
- **The mapping, fixed by spec §9.2 — do not relitigate per file:**
  - `fontSize="sm"` → `textStyle="body"`.
  - `fontSize="xs"` → `textStyle="label"` for column headers, badges and meta; `textStyle="bodySm"` for a secondary line of prose. Judge per site.
  - `fontSize="lg"` on a `Dialog.Title` → `textStyle="cardTitle"`.
  - `fontSize="xl"` on an out-of-shell page title → `textStyle="pageTitle"`.
  - `fontSize="11px"` / `"10px"` / `"2xs"` / `"12px"` → `textStyle="label"`. That is the floor; nothing goes below it.
  - `fontSize="40px"` / `"28px"` / `"24px"` on a `Box` wrapping a Material glyph is **not type** — it is a glyph box size inside a hand-rolled empty state. Those sites are absorbed by `EmptyState`, which fixes its own icon at 32px in `muted`. Do not map them to a type role.
- **Spacing:** values come from `0 · 1 · 2 · 3 · 4 · 6 · 8 · 12`, or the semantic layout tokens `gutter` (1rem), `stack` (1.5rem), `section` (2rem). Off-scale values (`1.5`, `2.5`, `3.5`, `0.5`) move to the nearest allowed step. Named tokens, `calc()` strings and responsive objects whose branches are all in-scale are legal — the guard checks numbers only. Per-app density values are in `admin/src/theme/density.ts`: `control` 36px, `row` 40px, `gutter` 6 (Chakra step, = 24px), `touch` 32px, `icon` `icon.sm`. Import them as `import { density } from '@/theme/density'`.
- **Colour:** use the semantic roles in `admin/src/theme/semantic.ts`. **Read that file once before your first edit** — the role names are not guessable and getting them wrong is the most likely way to waste a cycle in this plan. What exists:
  - Surfaces: `bg`, `surface`, `surfaceContainer.lowest/low/DEFAULT/high/highest`.
  - Ink: `text`, `muted`. Lines: `border`, `outline` (meaningful, clears 3:1), `outlineVariant`.
  - `primary`, `primary.hover`, `primary.active`, `onPrimary`, `primaryContainer`, `onPrimaryContainer`.
  - `secondaryContainer` / `onSecondaryContainer` (M3's nav-indicator role).
  - `success`, `warning`, `info` and **`danger`** — each with `.hover`/`.active`, an `on*` and a `*Container`/`on*Container` pair. **The destructive role is `danger`, not `error`.** There is no `error` token; `errorContainer` does not exist.
  - `brandPlate` / `onBrandPlate` after Task 3.
  - Legacy flat aliases `primaryHover` and `dangerHover` exist for P1 call sites; **do not add new uses** — the nested `primary.hover` is the real token.
  - `warning` is a fill role only. Warning-coloured *text* goes on `warningContainer` via `onWarningContainer`.
- **Never hand-pick a raw scale step** such as `pasture.600` or `gray.100` — that is a repeat review finding on this branch, and `admin/` carries roughly 230 such sites. Chakra's own defaults (`fg.muted`, `bg.subtle`, `bg.panel`, `border.emphasized`) are equally forbidden: they bypass Sator's ramp entirely. If a role you need genuinely has no equivalent, use the nearest and **record the gap in your report** rather than inventing a token inside a screen task.
  - **No dark surface lighter than `gray.600`** (spec §6, standing rule).
- **Restraint rule 4:** a secondary action is **always rendered and `disabled`**, never conditionally mounted.
- **`ErrorState` copy** is chosen from the API error's machine-readable `code`, never by matching message text.
- **Out of scope, do not propose:** `DataTable` (the grids keep their markup), `Sheet` / bottom sheets, `Sator*` component prefixes, any product change — no new search, filter, column or copy — and `admin/`'s pre-existing intra-feature barrel cycles.
- **`100vh`:** correct only outside the shell (`SignIn`, `SignUp`, `AcceptTerms`, `AcceptInvitePage`, `ForgotPasswordPage`, `ResetPasswordPage`). Inside the shell it must be `minH="full"`. Do not "fix" the full-screen pages.
- **Verification per task:** `.claude/skills/run-sator/scripts/verify-frontend.sh admin` while iterating; `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full` before the commit. Both from the repo root. Tasks 3 and 4 also run it for `app`.
- **Tests:** never write a vacuous assertion. Run every new test **red first** and confirm it fails *for the reason you intended* before implementing. Three vacuous assertions were found during P5a.
- **jsdom green is not evidence.** The suite guards behaviour only. Appearance is guarded by the per-unit Chromium gate, which is a gate, not a formality.
- **Comments:** short, only where non-obvious, and only *why* — never *what*.
- **Git:** commit by exact pathspec — `git commit -m "..." -- <paths>` — never a directory pathspec and never a bare `git add .`. Multiple agents share one git index; a sibling's staged work rides into a broad commit. If you find a file you did not change in your own commit, **stop and report it**; history repair belongs to the coordinator. Never merge to `main`, never push, never `--force`.
- **i18n:** Portuguese-first. Every new key must be added to all three of `admin/src/i18n/translations/{pt,en,es}.ts`.

---

### Task 1: Wrap `admin/`'s test harness in `LanguageProvider`

`admin/src/test/utils.tsx:16-21`'s `TestProvider` does not mount `LanguageProvider`. Component-level tests work only because `LanguageContext`'s default `t` is bound to the pt dictionary, so every existing test asserts Portuguese copy *by accident*. `renderApp` (line 43) does mount it, which is why the defect is invisible. P5c writes i18n-sensitive assertions in nine units, so the harness must assert Portuguese by choice first. Found during P5a and deliberately deferred to here; `app/` got the same fix in P5b Task 1.

**Files:**
- Modify: `admin/src/test/utils.tsx:16-21`, `admin/src/test/utils.tsx:43-61`
- Test: `admin/src/test/utils.test.tsx` (create)

**Interfaces:**
- Consumes: nothing.
- Produces: `render(ui, options?)` from `@/test/utils` now mounts `<Provider><Toaster/><LanguageProvider>{children}</LanguageProvider></Provider>`. `renderApp(initialRoute)` keeps its signature and no longer nests a second `LanguageProvider`.

- [ ] **Step 1: Write the failing test**

Create `admin/src/test/utils.test.tsx`. Asserting a Portuguese string alone proves nothing — the context default supplies it. The only observable difference is `setLanguage`: a no-op in the default, real in the provider.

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

`common.retry` is `'Tentar novamente'` in `pt.ts:9` and `'Try again'` in `en.ts:11`. Confirm both before running.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd admin && npx vitest run src/test/utils.test.tsx`

Expected: FAIL on the second assertion — `Unable to find an element with the text: Try again`, because the no-op `setLanguage` left the pt copy on screen. The first assertion passing is expected and is not the point. If the failure is anything else (module resolution, render error), fix that first.

- [ ] **Step 3: Add the provider to the shared wrapper**

In `admin/src/test/utils.tsx`:

```tsx
const TestProvider = ({ children }: { children: React.ReactNode }) => (
    <Provider>
        <Toaster />
        <LanguageProvider>{children}</LanguageProvider>
    </Provider>
)
```

Then delete the now-redundant `<LanguageProvider>` wrapper inside `renderApp` (lines 46 and 58), leaving `<MemoryRouter><AuthProvider>…`. Nesting two providers is harmless but misleading about where the language comes from.

- [ ] **Step 4: Run the full suite**

Run: `cd admin && npx vitest run`

Expected: PASS, 28 files / 178 tests as of P5a's last count. A test that now fails is a test that was asserting the context default's behaviour — report it, do not paper over it.

- [ ] **Step 5: Commit**

```bash
git commit -m "test(admin): render tests inside a real LanguageProvider" -- admin/src/test/utils.tsx admin/src/test/utils.test.tsx
```

---

### Task 2: Port the token guard to `admin/`

`app/scripts/check-migrated-tokens.mjs` enforces the vocabulary against a per-file allowlist and is wired into `app-ci.yml:36`. `admin/` has no equivalent, so nothing stops a migrated file from regressing. Port it verbatim with an empty allowlist; every later unit appends its own files.

**Files:**
- Create: `admin/scripts/check-migrated-tokens.mjs`
- Create: `admin/scripts/migrated-files.json`
- Modify: `admin/package.json` (scripts block)
- Modify: `.github/workflows/admin-ci.yml`

**Interfaces:**
- Consumes: nothing.
- Produces: `cd admin && npm run check:tokens`, exit 0 when every path listed in `admin/scripts/migrated-files.json` is clean, exit 1 with `file:line` diagnostics otherwise. Later tasks append repo-relative-to-`admin/` paths (e.g. `"src/features/legal/components/LegalPage.tsx"`) to that array.

- [ ] **Step 1: Read the `app/` guard**

Read `app/scripts/check-migrated-tokens.mjs` end to end and `app/scripts/migrated-files.json`. Note exactly which patterns it rejects (raw `fontSize`, legacy and raw-px radii, off-scale spacing, directional radius shorthands) and how it resolves paths.

- [ ] **Step 2: Copy it and point it at `admin/`**

`admin/scripts/` does not exist yet, so create it:

```bash
mkdir -p admin/scripts
cp app/scripts/check-migrated-tokens.mjs admin/scripts/check-migrated-tokens.mjs
echo '[]' > admin/scripts/migrated-files.json
```

**No code change is needed.** The script resolves its own root with `path.resolve(here, '..')` (line 9), so dropped into `admin/scripts/` it reads `admin/scripts/migrated-files.json` and resolves paths against `admin/`. Its spacing scale (`0 1 2 3 4 6 8 12`, line 65) is the shared one and contains no `app/`-specific value — `admin/`'s `density.gutter` of `6` is already in it. Change only the header comment on line 2, which says "Guards P5b's migrated files": make it P5c's. Do not otherwise diverge the two scripts; a rule that differs between apps is a rule nobody can state.

- [ ] **Step 3: Verify it passes on an empty allowlist and fails on a dirty file**

Run: `cd admin && node scripts/check-migrated-tokens.mjs`
Expected: exit 0, `check:tokens clean across 0 migrated file(s)`.

Then temporarily add `"src/features/legal/components/LegalPage.tsx"` to the allowlist and re-run.
Expected: FAIL with three findings — `raw fontSize` at line 48, `legacy radius` for `rounded="lg"` at line 75, and `Heading size` at line 66. All three prove a different rule fires; if only some appear, the copy is damaged. Revert the allowlist to `[]` afterwards.

- [ ] **Step 4: Wire the script and CI**

In `admin/package.json`, mirroring `app/package.json:12`:

```json
"check:tokens": "node scripts/check-migrated-tokens.mjs"
```

In `.github/workflows/admin-ci.yml`, add the step **between "Set up env" (line 32) and "Run tests" (line 35)**, matching `app-ci.yml`'s wording exactly:

```yaml
      - name: Check migrated design tokens
        run: npm run check:tokens
```

The job already sets `defaults.run.working-directory: admin` (line 17), so the step needs no `working-directory` of its own.

- [ ] **Step 5: Verify**

Run: `cd admin && npm run check:tokens`
Expected: exit 0.

- [ ] **Step 6: Commit**

```bash
git commit -m "build(admin): add the migrated-token guard with an empty allowlist" -- admin/scripts/check-migrated-tokens.mjs admin/scripts/migrated-files.json admin/package.json .github/workflows/admin-ci.yml
```

---

### Task 3: `logoPlate` → `brandPlate`, and adopt it in `app/`

`semantic.ts:31-33` defines `logoPlate` (`transparent` light, `gray.200` dark) and `onLogoPlate`. The name is the footer's; the shape is what any uploaded brand art needs — a plate only where the surface would otherwise swallow it. Five other sites hand-pick a grey for exactly this. Rename, then adopt the two `app/` sites here; the three `admin/` sites belong to Task 11, which owns those files.

`semantic.ts` is inside the CI byte-identical guard, so both apps move in the same commit. No test pins either name and `app/src/components/layout/Footer.tsx` is the only current consumer, so the rename is free — Sator has never deployed, no alias is kept.

**Files:**
- Modify: `app/src/theme/semantic.ts:31-33`, `admin/src/theme/semantic.ts:31-33`
- Modify: `app/src/components/layout/Footer.tsx:84,93`
- Modify: `app/src/components/layout/Header.tsx:41`
- Modify: `app/src/features/auth/components/AccountPanel.tsx:175`

**Interfaces:**
- Consumes: nothing.
- Produces: the colour roles `brandPlate` and `onBrandPlate`, usable as `bg="brandPlate"` / `borderColor="onBrandPlate"` in both apps. `logoPlate` and `onLogoPlate` no longer exist.

- [ ] **Step 1: Write the failing test**

Add to `app/src/theme/theme.test.ts` (and, because the file is byte-identical, the same block lands in `admin/src/theme/theme.test.ts`):

```ts
it('exposes the brand-art plate role and no longer the footer-specific name', () => {
    expect(system.tokens.getByName('colors.brandPlate')).toBeDefined()
    expect(system.tokens.getByName('colors.onBrandPlate')).toBeDefined()
    expect(system.tokens.getByName('colors.logoPlate')).toBeUndefined()
})
```

`system.tokens.getByName(...)` is the accessor this file already uses throughout (see `theme.test.ts:66`, `:122`, `:250`, and `:297` for the exact `toBeUndefined()` shape used to assert a token's absence). Do not reach for `categoryMap`.

- [ ] **Step 2: Run it**

Run: `cd app && npx vitest run src/theme/theme.test.ts`
Expected: FAIL — `expected false to be true` on `brandPlate`.

- [ ] **Step 3: Rename in both `semantic.ts` files**

```ts
    // A plate behind uploaded brand art: light mode's surface already reads as
    // one, dark mode would swallow the artwork. The real cure is dark-mode
    // logo variants from the partners; until then this is the floor.
    brandPlate: { value: { _light: "transparent", _dark: "{colors.gray.200}" } },
    // Hairlines and text sitting on that plate, which is light in both modes.
    onBrandPlate: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.400}" } },
```

Apply the identical edit to `admin/src/theme/semantic.ts`. Then confirm the guard's premise still holds:

Run: `diff app/src/theme/semantic.ts admin/src/theme/semantic.ts`
Expected: no output.

- [ ] **Step 4: Update `app/`'s call sites**

- `Footer.tsx:84` `bg="logoPlate"` → `bg="brandPlate"`; `:93` `borderColor="onLogoPlate"` → `borderColor="onBrandPlate"`.
- `Header.tsx:41` `bg={brandLogoUrl ? 'gray.100' : 'secondaryContainer'}` → `bg={brandLogoUrl ? 'brandPlate' : 'secondaryContainer'}`. This deliberately removes the always-on light plate: in light mode the header surface is already light, and the patch was visible.
- `AccountPanel.tsx:175` `bg={brandLogoUrl ? { _light: 'surfaceContainer', _dark: 'gray.200' } : 'surfaceContainer'}` → `bg={brandLogoUrl ? 'brandPlate' : 'surfaceContainer'}`.

Grep both apps for any remaining `logoPlate` before moving on:

Run: `grep -rn "logoPlate" app/src admin/src`
Expected: no output.

- [ ] **Step 5: Verify both apps**

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`
Expected: green in both, including the byte-identical token CI check if the script runs it.

- [ ] **Step 6: Commit**

```bash
git commit -m "refactor: rename logoPlate to brandPlate and use it for uploaded art" -- app/src/theme/semantic.ts admin/src/theme/semantic.ts app/src/theme/theme.test.ts admin/src/theme/theme.test.ts app/src/components/layout/Footer.tsx app/src/components/layout/Header.tsx app/src/features/auth/components/AccountPanel.tsx
```

**GATE:** `app/` only, 390 and 1440, light and dark: the footer's shared logo plate, the header's brand logo, and the account panel's logo. `Header.tsx`'s light-mode plate disappearing is the intended change — confirm the logo still reads against the header surface. If a partner's artwork is dark-on-transparent this is where it shows.

---

### Task 4: Clear the t-shirt `fontSize` values from both apps' recipes

Spec §8 requires that no component render a raw `fontSize` "including `theme/recipes.ts` itself". Both apps' recipes still carry six and five respectively, so screens are being judged against a rule the recipe layer breaks. This is P5's own debt, carried since P5b; it is cleared here because P5c is the last phase that touches the recipe layer.

**Files:**
- Modify: `app/src/theme/recipes.ts:85,95,127,150,179,182`
- Modify: `admin/src/theme/recipes.ts:85,95,127,157,160`

**Interfaces:**
- Consumes: nothing.
- Produces: dialog, tooltip, popover and toast slot recipes styled with `textStyle` instead of `fontSize`. No exported name changes.

- [ ] **Step 1: Read both files and map each site**

Read `app/src/theme/recipes.ts` and `admin/src/theme/recipes.ts` in full. For each `fontSize`, identify the slot it styles (dialog title, dialog description, tooltip content, popover body, toast title/description) and pick the role by spec §9.2's mapping: a dialog title is `cardTitle`, its description is `body`, tooltip and toast body are `bodySm`, a toast title is `body`.

The two responsive values need a ruling rather than a substitution: `fontSize: { base: "lg", md: "xl" }` at line 85 and `{ base: "sm", md: "md" }` at line 95. The seven roles are not responsive. Collapse each to the single role that matches the desktop reading — `cardTitle` and `body` — and record in your report that the responsive step was dropped deliberately. If that visibly shrinks a mobile dialog title, the gate will show it.

- [ ] **Step 2: Replace `fontSize` with `textStyle` in `app/`**

Within a recipe's style object the prop is `textStyle`, exactly as in a component. Example shape:

```ts
        title: {
            textStyle: "cardTitle",
        },
```

Delete any `fontWeight` or `letterSpacing` sitting beside a replaced `fontSize` — the role carries both. Leave `lineHeight` only if it differs from the role's on purpose, and say why in a comment if you keep one.

- [ ] **Step 3: Apply the same change to `admin/`**

`admin/`'s recipes are per-app and **outside** the byte-identical guard, so the two files are allowed to differ — but they should not differ here. Make the same role choices. Do not `diff`-force them.

- [ ] **Step 4: Verify both apps**

Run: `grep -n "fontSize" app/src/theme/recipes.ts admin/src/theme/recipes.ts`
Expected: no output.

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh app --full`
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`
Expected: green in both.

- [ ] **Step 5: Commit**

```bash
git commit -m "refactor: put both apps' recipes on the type roles" -- app/src/theme/recipes.ts admin/src/theme/recipes.ts
```

**GATE:** both apps, 390 and 1440, light and dark. Open one dialog, one tooltip, one popover and one toast in each app. This task changes `app/` without any `app/` screen being in the diff — it is the one place in P5c where a regression would land somewhere nobody is looking.

---

### Task 5 (Unit 1): `/legal/:document` — `LegalPage` + `MarkdownViewer`

Type-heavy, no data, no interaction. The type scale either works in `admin/` or it does not, and this is the cheapest place to find out. Both files also lean on Chakra's own `fg.muted` / `bg.subtle` / `border.emphasized` defaults, which bypass Sator's ramp entirely.

`MarkdownViewer` is the only file in `admin/` that uses `<Heading size>` with a responsive object. Its four heading levels exceed the four-role budget on their own if each takes a distinct role, so h3 and h4 collapse onto `cardTitle` — a markdown document with four visually distinct heading levels is not something these legal documents need.

**Files:**
- Modify: `admin/src/features/legal/components/LegalPage.tsx:48,66,75`
- Modify: `admin/src/features/legal/components/MarkdownViewer.tsx:44,49,54,59,64,89,92,98,99,108,123,124,141,155,163,183`
- Modify: `admin/scripts/migrated-files.json`
- Test: `admin/src/features/legal/components/MarkdownViewer.test.tsx` (create if absent)

**Interfaces:**
- Consumes: the guard from Task 2.
- Produces: nothing.

- [ ] **Step 1: Write the failing test**

The migration's one behavioural risk is collapsing h3 and h4 onto one role — a reader must still be able to navigate the document by heading level, which is a semantics question, not a size one.

```tsx
import { render, screen } from '@/test/utils'
import { MarkdownViewer } from './MarkdownViewer'

it('keeps every heading level addressable after the type roles collapse h3 and h4', () => {
    // MarkdownViewer takes its markdown as children, not a prop —
    // LegalPage.tsx:79 calls it as <MarkdownViewer>{doc.markdown}</MarkdownViewer>.
    render(<MarkdownViewer>{'# One\n\n## Two\n\n### Three\n\n#### Four'}</MarkdownViewer>)
    expect(screen.getByRole('heading', { level: 1, name: 'One' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Two' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 3, name: 'Three' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 4, name: 'Four' })).toBeInTheDocument()
})
```


- [ ] **Step 2: Run it**

Run: `cd admin && npx vitest run src/features/legal`
Expected: PASS immediately — the `as="h3"` / `as="h4"` props already carry the level. That is fine: this is a **regression guard** against the migration dropping `as` while deleting `size`, not a driver. Say so in your report. Then temporarily delete `as="h4"` from line 59, re-run, confirm it goes red naming level 4, and revert.

- [ ] **Step 3: Migrate `LegalPage`**

- `:48` `<Text color="fg.muted" fontSize="sm">` → `<Text color="muted" textStyle="body">`.
- `:65-69` `<Heading size={{ base: "xl", md: "2xl" }} letterSpacing="-0.02em" display={{ base: "none", md: "block" }}>` → `textStyle="pageTitle"`, `size` and `letterSpacing` deleted, `display` kept. This is the document title, rendered above the shell's content area and hidden below `md`, so `pageTitle` is right. The guard flags `<Heading size>` explicitly, so this site fails CI until it moves.
- `:75` `bg={{ base: "transparent", md: "bg.panel" }}` → `{ base: "transparent", md: "surface" }`. `bg.panel` is a Chakra default and bypasses Sator's ramp.
- `:76` `rounded="lg"` → `borderRadius="control"`.

- [ ] **Step 4: Migrate `MarkdownViewer`**

- `:44` h1 `size={{ base: "xl", md: "2xl" }} fontWeight="semibold" letterSpacing="-0.02em"` → `textStyle="pageTitle"`, all three props deleted, `as="h1"` and the `mt`/`mb` kept.
- `:49` h2 → `textStyle="sectionTitle"`, same deletions.
- `:54` h3 and `:59` h4 → `textStyle="cardTitle"` both, `as` kept. Four roles used in the file; at the cap.
- `:64` body paragraph, `:89` list item, `:92` blockquote, `:183` the root box: `fontSize={{ base: "sm", md: "md" }}` → `textStyle="body"`, and delete the `lineHeight="1.7"` on `:64`/`:89` — `body`'s 1.375rem/0.9375rem is the ratio the role fixes. If 1.7 is genuinely wanted for long-form legal prose, that is a token change, not a per-file override: record it and leave the role's value.
- `:99` table `fontSize={{ base: "xs", md: "sm" }}` → `textStyle="bodySm"`. That is a fifth role in the file; drop it to `body` and keep `Table.Root size="sm"` for the density instead. Report the choice.
- `:108` `fontWeight="semibold" bg="bg.subtle"` → `textStyle="label"` … **no**: that would be a fifth role. Use `bg="surfaceContainer"` and leave the weight to the table recipe; delete `fontWeight`.
- `:124` and `:163` `fontSize="0.875em"` / `{ base: "0.8em", md: "0.875em" }` on inline and block code: these are relative-to-parent by design so code matches its surrounding text. Replace with `textStyle="body"` on the block and, for inline code, delete the `fontSize` entirely and let it inherit — that is what `em` was approximating.
- `:141` `fontSize="xs"` on the code block's language label → `textStyle="label"`. Sixth role. Instead delete the label's `fontSize` and let it inherit from the block; report it.
- `:98` `rounded="md"` → `borderRadius="surface"` (a table scroll area is a surface). `:123` `rounded="sm"` → `borderRadius="control"`. `:155` `rounded="md"` → `borderRadius="surface"`.
- `:92` `borderColor="border.emphasized"` → `borderColor="border"`, `color="fg.muted"` → `color="muted"`.

**Role budget check before you commit:** count the distinct `textStyle` values across both files. If it exceeds four, collapse the least load-bearing distinction and report which — do not add a fifth.

- [ ] **Step 5: Run tests**

Run: `cd admin && npx vitest run src/features/legal`
Expected: PASS.

- [ ] **Step 6: Append to the allowlist and verify**

Add to `admin/scripts/migrated-files.json`:

```json
[
  "src/features/legal/components/LegalPage.tsx",
  "src/features/legal/components/MarkdownViewer.tsx"
]
```

Run: `cd admin && npm run check:tokens` → clean across 2 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 7: Commit**

```bash
git commit -m "refactor(admin): migrate the legal document screen onto the token vocabulary" -- admin/src/features/legal/components/LegalPage.tsx admin/src/features/legal/components/MarkdownViewer.tsx admin/src/features/legal/components/MarkdownViewer.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark, on a real legal document (`/legal/terms`). Read it as a document: heading hierarchy legible without four distinct sizes, table readable at 390, code blocks not overflowing. This gate also covers Task 4's recipe change and Task 3's `app/` plates if those have not been shown yet.

---

### Task 6 (Unit 2): the out-of-shell pages, and `AuthCard`

Six full-screen pages render outside the shell: `SignIn`, `SignUp`, `AcceptInvitePage`, `ForgotPasswordPage`, `ResetPasswordPage` and `AcceptTerms` (mounted as a gate at `App.tsx:56`, not as a route). They are near-identical clones of one card: a gradient background, a 4px accent bar, a rounded icon plate, a title, a subtitle, a form, a primary button. Between them they hand-pick `pasture.*` and `gray.900` about sixty times, and every one of those sites would otherwise be fixed six times identically.

So this unit extracts the shell before migrating it. This is not speculative reuse — the repetition already exists six times over, and `ErrorState` was extracted in P5a for the same reason at a lower count.

**Files:**
- Create: `admin/src/features/auth/components/AuthCard.tsx`
- Create: `admin/src/features/auth/components/AuthCard.test.tsx`
- Modify: `admin/src/features/auth/components/SignIn.tsx:60,67,79,86,96-107,111,124-125,149,152,161,182,185,194,206-217`
- Modify: `admin/src/features/auth/components/SignUp.tsx:48,55,67,74,84-95,99,111,132,135,143,164,167,175,196,199,207,215-227,235,239-242`
- Modify: `admin/src/features/auth/components/AcceptInvitePage.tsx:55,58,64,67,74-77,108-110,115-116`
- Modify: `admin/src/features/auth/components/ForgotPasswordPage.tsx:37,40,46,49,56-59,80-82,87-88,102`
- Modify: `admin/src/features/auth/components/ResetPasswordPage.tsx:55,58,64,67,74-77,108-110,115-116`
- Modify: `admin/src/features/legal/components/AcceptTerms.tsx:41,43,53,58,61,65,85,100,112,119,128-130,136-139,144,156,184-190,202-210`
- Modify: `admin/src/features/auth/components/index.ts` (barrel)
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: the guard from Task 2, the harness from Task 1.
- Produces:

```tsx
// admin/src/features/auth/components/AuthCard.tsx
export interface AuthCardProps {
    icon: React.ElementType
    title: string
    subtitle?: string
    children: React.ReactNode
    /** Rendered under the card, outside its surface — the "already have an account?" line. */
    footer?: React.ReactNode
}
export function AuthCard(props: AuthCardProps): React.ReactElement
```

`AuthCard` owns: the `minH="100vh"` centred flex, the gradient background, the 4px `primary` accent bar, the `surface` card at `borderRadius="surface"`, the icon plate at `borderRadius="control"` on `primary`/`onPrimary`, the `pageTitle` title and the `body` `muted` subtitle. It owns **no** form state and no submit handler. It is **not** `lazy()`-loaded, so exporting it from the feature barrel is allowed.

- [ ] **Step 1: Write the failing test**

Create `admin/src/features/auth/components/AuthCard.test.tsx`:

```tsx
import { MdLock } from 'react-icons/md'
import { render, screen } from '@/test/utils'
import { AuthCard } from './AuthCard'

it('renders the title as a level-1 heading with its children and footer', () => {
    render(
        <AuthCard icon={MdLock} title="Entrar" subtitle="Acesse o painel" footer={<a href="/x">voltar</a>}>
            <button>enviar</button>
        </AuthCard>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
    expect(screen.getByText('Acesse o painel')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'enviar' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'voltar' })).toBeInTheDocument()
})

it('omits the subtitle element entirely when no subtitle is given', () => {
    render(<AuthCard icon={MdLock} title="Entrar"><span>x</span></AuthCard>)
    expect(screen.queryByText('Acesse o painel')).not.toBeInTheDocument()
})
```

- [ ] **Step 2: Run it**

Run: `cd admin && npx vitest run src/features/auth/components/AuthCard.test.tsx`
Expected: FAIL — `Failed to resolve import "./AuthCard"`.

- [ ] **Step 3: Write `AuthCard`**

Model the markup on `SignIn.tsx:60-112`, which is the most complete of the six. Every colour becomes a role: the accent bar and icon plate `bg="primary"`, the plate's glyph `color="onPrimary"`, the card `bg="surface"`. The gradient at `SignIn.tsx:67` (`gradientFrom={{ _light: "pasture.50", _dark: "pasture.900" }}`) is the one honest hold-out: `pasture.50` is a full step lighter than `primaryContainer` (`pasture.100`), so the substitution is not free. Use `primaryContainer` anyway and **report that the gradient's light end got one step darker** — a new `primaryContainer.low` role is a token decision, not a screen decision, and it does not get made inside this task.

Title is `<Heading as="h1" textStyle="pageTitle">`, subtitle `<Text textStyle="body" color="muted">`. Card `borderRadius="surface"`, icon plate `borderRadius="control"` and `boxSize={density.touch}`. `minH="100vh"` is correct here — this renders outside the shell.

- [ ] **Step 4: Run the test**

Run: `cd admin && npx vitest run src/features/auth/components/AuthCard.test.tsx`
Expected: PASS.

- [ ] **Step 5: Move all six pages onto it**

For each page: delete its copy of the shell markup, wrap its form in `<AuthCard icon={…} title={…} subtitle={…}>`, and migrate what is left.

Common to all six, applied per site:
- `Field.Label fontSize="sm" fontWeight="500"` → `textStyle="label"`, both props deleted.
- `Input fontSize="sm"` → `textStyle="body"`; the `_focus` `borderColor={{ _light: "pasture.500", _dark: "pasture.400" }}` → `borderColor="primary"`.
- The primary button's whole `bg`/`color`/`_hover`/`_active`/`fontWeight`/`fontSize`/`borderRadius` block → delete it and use the recipe's `colorPalette` variant, checking `admin/src/theme/recipes.ts` first. A manual restyle that duplicates the recipe is exactly the adoption failure P5 exists to fix. If the recipe does not produce the same result, use `bg="primary" color="onPrimary" textStyle="label" borderRadius="control"` with `_hover={{ bg: "primary.hover" }}` and `_active={{ bg: "primary.active" }}` — those nested tokens exist, so there is no gap to report here.
- `Field.ErrorText fontSize="xs"` → `textStyle="bodySm"`; the error box's `{ _light: "red.600", _dark: "red.300" }` → `dangerContainer` with `onDangerContainer` ink. **The role is `danger`, not `error`** — `semantic.ts` has no `error` token at all.
- The info box (`AcceptInvitePage:74-77`, `ForgotPasswordPage:56-59`, `ResetPasswordPage:74-77`) → `bg="primaryContainer"`, `color="onPrimaryContainer"`, `borderColor="outline"`, `borderRadius="control"`.

`AcceptTerms` additionally has: the `DocLink` row (`:41` `borderRadius="xl"` → `control`, `:43` `_active` `gray.100`/`gray.600` → `surfaceContainer.high`, `:53` `borderRadius="lg"` → `control`, `:58`/`:65` `Icon fontSize="md"` → `boxSize={density.icon}`, `:61` `fontSize="sm" fontWeight="500"` → `textStyle="body"`), the doc-link group `:156` `borderRadius="2xl"` → `surface`, and the checkbox `_checked` block `:184-186` → `bg="primary" borderColor="primary" color="onPrimary"`. Its `:190` `fontSize="sm"` → `textStyle="body"`.

Off-scale spacing to move: `mb={1.5}` ×3 in `SignUp` (→ `1`), `p={1.5}`/`mt={0.5}`/`gap={0.5}` wherever the guard flags them.

Each page's own role budget: `pageTitle`, `body`, `label`, `bodySm`. Four, at the cap. If a page needs a fifth, it is doing something the other five are not — report it before adding one.

- [ ] **Step 6: Run the auth and legal suites**

Run: `cd admin && npx vitest run src/features/auth src/features/legal`
Expected: PASS. Tests that queried the old shell markup by class or structure will break — rewrite them to query by role, do not restore the markup.

- [ ] **Step 7: Append to the allowlist and verify**

Add all seven paths (`AuthCard.tsx`, the five auth pages, `AcceptTerms.tsx`) to `admin/scripts/migrated-files.json`.

Run: `cd admin && npm run check:tokens` → clean across 9 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 8: Commit**

```bash
git commit -m "refactor(admin): extract AuthCard and migrate the out-of-shell pages" -- admin/src/features/auth/components/AuthCard.tsx admin/src/features/auth/components/AuthCard.test.tsx admin/src/features/auth/components/SignIn.tsx admin/src/features/auth/components/SignUp.tsx admin/src/features/auth/components/AcceptInvitePage.tsx admin/src/features/auth/components/ForgotPasswordPage.tsx admin/src/features/auth/components/ResetPasswordPage.tsx admin/src/features/auth/components/index.ts admin/src/features/legal/components/AcceptTerms.tsx admin/scripts/migrated-files.json
```

**GATE:** all six pages, 390 and 1440, light and dark. `/sign-in` is the first thing an admin ever sees and the palette change here is the largest in the plan — check the accent bar, icon plate, focused input border and the checked checkbox on `AcceptTerms` in both modes. Also drive one real submit on `/sign-in` so the error state renders.

---

### Task 7 (Unit 3): the shared controls — `SearchBar`, `TablePagination`, `AppSelect`

All four grids consume these, so they migrate before any grid. Small files, high blast radius.

`AppSelect` is already partly migrated — it carries `borderRadius="control"` and `"surface"` from the P5b follow-up — but keeps `fontSize="sm"` ×2 and the subheader's `fontSize="xs" fontWeight="600" letterSpacing="0.06em"`, deliberately left until `admin/` moved onto `textStyle`. That is now.

**Files:**
- Modify: `admin/src/components/common/SearchBar.tsx:33,36,37`
- Modify: `admin/src/components/common/TablePagination.tsx:26,31,34,38,42,45`
- Modify: `admin/src/components/ui/AppSelect.tsx:67,107,108,114,146`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: the guard from Task 2.
- Produces: no signature changes. `AppSelect`'s subheader keeps its uppercase treatment; only its type source changes.

- [ ] **Step 1: Write the failing test**

The one real risk is `AppSelect`'s sentinel empty item and its group subheaders surviving the type change — both were added to fix real defects and neither is obvious from the markup.

Add to `admin/src/components/ui/AppSelect.test.tsx` (create if absent):

`AppSelect`'s real signature is `{ value, onValueChange, options?, groups?, placeholder, label, emptyOptionLabel? }` — `placeholder` and `label` are **required**, options are `options`, not `items`, and the sentinel comes from `emptyOptionLabel`:

```tsx
it('keeps the sentinel empty item selectable so a filter can return to all', async () => {
    render(
        <AppSelect
            value=""
            onValueChange={() => {}}
            label="Gênero"
            placeholder="Selecione"
            emptyOptionLabel="Todos"
            options={[{ label: 'Brachiaria', value: 'b' }]}
        />,
    )
    await userEvent.click(screen.getByRole('combobox'))
    expect(await screen.findByRole('option', { name: 'Todos' })).toBeInTheDocument()
})
```

Confirm the `emptyOptionLabel` semantics in the file before running — if the sentinel is only emitted under a condition, satisfy it rather than changing it.

- [ ] **Step 2: Run it**

Run: `cd admin && npx vitest run src/components/ui/AppSelect.test.tsx`
Expected: PASS if the props were read correctly. Confirm it is not vacuous: temporarily filter the sentinel out of the rendered items, re-run, see it go red naming `Todos`, revert.

- [ ] **Step 3: Migrate the three files**

`SearchBar`: `:33` `borderRadius="lg" fontSize="sm"` → `borderRadius="control" textStyle="body"`. `:36` `_focus` `borderColor` → `borderColor="primary"`. `:37` the `boxShadow` ring interpolating `{colors.pasture.600}` / `{colors.pasture.400}` → `{colors.primary}`; check `semantic.ts` for the exact reference syntax the other roles use.

`TablePagination`: `:26` and `:38` `fontSize="sm"` → `textStyle="body"`. `:31` and `:42` `borderRadius="full"` stays — `full` is allowed. `:34` and `:45` `_hover={{ bg: pasture.50/pasture.900, color: pasture.700/pasture.400 }}` → `_hover={{ bg: "surfaceContainer.high", color: "primary" }}`.

`AppSelect`: `:67` and `:146` `fontSize="sm"` → `textStyle="body"`. `:107-114` the subheader's `fontSize="xs" fontWeight="600" letterSpacing="0.06em"` → `textStyle="label"`, all three deleted. **`label` is 12px/550/0.02em against the subheader's 12px/600/0.06em.** The size matches; the weight and tracking do not. Take the role's values — that is the whole point of the vocabulary — and flag the visual delta in your report so the gate looks at it specifically. `textTransform="uppercase"` is not type and stays.

- [ ] **Step 4: Run tests**

Run: `cd admin && npx vitest run src/components`
Expected: PASS.

- [ ] **Step 5: Append to the allowlist and verify**

Add the three paths. Run: `cd admin && npm run check:tokens` → clean across 12 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 6: Commit**

```bash
git commit -m "refactor(admin): migrate the shared table controls onto the token vocabulary" -- admin/src/components/common/SearchBar.tsx admin/src/components/common/TablePagination.tsx admin/src/components/ui/AppSelect.tsx admin/src/components/ui/AppSelect.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark, on `/cultivars` (which has a search, a genus filter and pagination in one view). The subheader's tracking loss is the specific thing to judge — it was reshaped by hand two commits ago and this task overrides that with the role. If the role reads worse, the answer is to change the `label` role in `tokens.ts` for both apps, not to re-exempt this file.

---

### Task 8 (Unit 4): `/users` — `UsersTable` + `UserDialog`

The smallest grid, so it proves the 40px row against `body` before three larger grids inherit the decision. It has all four of the shapes every later grid repeats: a `LoadingSpinner`, a hand-rolled empty state with a glyph `Box`, a mobile card list and a desktop table.

**Files:**
- Modify: `admin/src/features/users/components/UsersTable.tsx:11,39,44,179,224-225,235,249,263,272,275,284,303`
- Modify: `admin/src/features/users/components/UserDialog.tsx:44,51`
- Modify: `admin/src/features/users/components/UsersTable.test.tsx:163`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: `LoadingState`, `EmptyState` and `FormField` from `@/components/common`; the migrated `SearchBar`/`TablePagination` from Task 7.
- Produces: the pattern the next three grid units copy — read this task before starting Task 9, 10 or 11.

- [ ] **Step 1: Write the failing test**

**Do not assert the spinner's absence by role.** `LoadingState` itself renders `role="status"` with `aria-label={t('common.loading')}` = `'Carregando…'`, so `queryByRole('status', { name: /carregando/i })` matches the *new* component and the obvious negative assertion is inverted. `LoadingSpinner` exposes no role at all. Assert on the skeleton's own hook instead:

```tsx
it('shows a skeleton shaped like the table while loading, not a spinner', () => {
    // Render with the users request still pending; follow the existing
    // mocking style in this file rather than inventing a new one.
    render(<UsersTable />)
    expect(screen.getAllByTestId('skeleton-row')).toHaveLength(5)
    expect(document.querySelector('.chakra-spinner')).toBeNull()
})
```

`data-testid="skeleton-row"` is real — `LoadingState.tsx` puts it on each row `Flex`. Its props are `{ rows = 5, rowHeight = density.row, columns = ['100%'], label? }`, so a `rows={5}` call genuinely produces five. Read `UsersTable.test.tsx:163`, which already comments on the `LoadingSpinner` behaviour — that test must be updated in the same commit.

- [ ] **Step 2: Run it**

Run: `cd admin && npx vitest run src/features/users`
Expected: FAIL — the spinner is still rendered and no skeleton rows exist.

- [ ] **Step 3: Replace the loading and empty states**

- `:179` `if (isLoading) return <LoadingSpinner />;` → `return <LoadingState rows={5} … />` with the geometry matching the table below it: `density.row` height, the three column widths the table uses. A skeleton that does not match the layout it replaces is a differently-shaped spinner.
- `:224-225` the glyph `Box` at `fontSize="28px"` plus the `Text` → one `<EmptyState icon={MdGroup} title={t('users.emptyState')} />`. Its signature is `{ icon: IconType, title: string, description?: string, action? }`; `title` is required and `description` is optional.
  - **The existing copy goes in `title`, not `description`, and no new i18n key is added.** `users.emptyState` is already a full sentence (`'Nenhum usuário encontrado.'`), and the same holds for the `emptyState` keys in cultivars, partners, brands and standards. Spec §3 wants a `bodySm` line saying what to do next, but writing new Portuguese product copy is not a refactor's job — leave `description` unset and record in your report that the "what to do next" line is owed. The same ruling applies in Tasks 9, 10 and 11; do not re-decide it per unit.
  - Do not add an `action` — the only action here is the header's invite button, already on screen.
- `:11` drop `LoadingSpinner` from the import, add `EmptyState` and `LoadingState`.

- [ ] **Step 4: Migrate type, radii and colour**

- `:44` avatar initials `fontSize="xs"` → `textStyle="label"`. `:39`/`:49` `borderRadius="full"` stays.
- `:235` `borderRadius="2xl"` → `surface`. `:284`/`:303` `borderRadius="md"` on the row action buttons → `control`.
- `:249` `fontSize="sm" fontWeight="600"` → `textStyle="body"`, weight deleted. `:263` `fontSize="xs"` (secondary email line) → `textStyle="bodySm"`. `:275` `fontSize="xs" fontWeight="500"` on the status pill → `textStyle="label"`, weight deleted.
- `:275` `color={user.pending ? "warning.600" : { _light: "pasture.500", _dark: "pasture.400" }}` → `color={user.pending ? "onWarningContainer" : "primary"}`. `:272` the 6px dot keeps `borderRadius="full"`; give it the same role for `bg`.
- `UserDialog:44` `borderRadius="2xl"` → `surface`; `:51` `fontSize="sm"` → `textStyle="body"`.
- The dialog's label/control/help/error blocks move onto `FormField`. This is `admin/`'s first `FormField` consumer — if the primitive does not fit, **report exactly how** rather than working around it, because nine more dialogs follow.

Roles used: `body`, `bodySm`, `label` on the table; the dialog is its own surface.

- [ ] **Step 5: Run tests**

Run: `cd admin && npx vitest run src/features/users`
Expected: PASS, including the rewritten `:163` assertion.

- [ ] **Step 6: Append to the allowlist and verify**

Add both component paths. Run: `cd admin && npm run check:tokens` → clean across 14 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 7: Commit**

```bash
git commit -m "refactor(admin): migrate the users screen onto the state primitives" -- admin/src/features/users/components/UsersTable.tsx admin/src/features/users/components/UserDialog.tsx admin/src/features/users/components/UsersTable.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark. Cold-load the page so the skeleton actually paints — throttle the network in devtools if it flashes past. Check the mobile card list at 390 and the table at 1440, the empty state with a filter that matches nothing, and one open `UserDialog`. **This is the gate that decides `body` at 15px in a 40px row.** If it reads cramped, say so now, before three more grids copy it.

---

### Task 9 (Unit 5): `/cultivars` — table, dialog and the details drawer

The largest unit by file count. `CultivarsTable` repeats the users pattern with two empty states (mobile and desktop) and a column-header block; the drawer's `primitives.tsx` is the one genuine conflict with the `label` role.

**Files:**
- Modify: `admin/src/features/cultivars/components/CultivarsTable.tsx:15,121,182,197,211,220,245-246,255,261-263,271-272,285,299,306,314,325,334`
- Modify: `admin/src/features/cultivars/components/CultivarDialog.tsx:117,158,182`
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/index.tsx:86,90,95,100`
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsView.tsx:20,27,28`
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsForm.tsx:29,33,51`
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/primitives.tsx:12,25,35,43,49,79,84,86,103,106,110,111,128,131,135,136,139`
- Modify: `admin/src/features/cultivars/components/CultivarsTable.test.tsx:169,181`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: the pattern established in Task 8; `LoadingState`, `EmptyState`, `FormField`.
- Produces: the ruling on `primitives.tsx`'s section labels, which Task 10 and 11 follow if they hit the same shape.

- [ ] **Step 1: Decide `primitives.tsx`'s section labels, and record it**

`primitives.tsx` has six labels at `12px/700/0.12em` and `12px/600/0.08em` uppercase (lines 12, 25, 103, 128) against `label`'s `12px/550/0.02em`. Spec §9.2 leaves this open deliberately. Two acceptable outcomes:

1. **The role absorbs them.** `textStyle="label"` plus `textTransform="uppercase"`, tracking dropped to the role's 0.02em. Simplest, and consistent with what Task 7 did to `AppSelect`'s subheader.
2. **They are the M3 list subheader** that `FormSelect` and `AppSelect` already landed on — `textStyle="label"`, `color="muted"`, and the tracking kept because a subheader is a different thing from a label.

Pick one, apply it to all six, and **write the ruling into your report**. Do not apply one to some and the other to the rest. Line 12's `color={{ _light: "pasture.600", _dark: "pasture.400" }}` becomes `color="primary"` either way; lines 25, 103, 128 already use `muted`.

- [ ] **Step 2: Write the failing test**

`CultivarsTable` renders its empty state twice — once for the mobile card list, once inside the desktop table body. Collapsing both onto `EmptyState` must not produce two simultaneously-visible copies.

```tsx
it('renders exactly one empty state when no cultivars match', async () => {
    // Follow this file's existing mocking style to return an empty list.
    render(<CultivarsTable />)
    expect(await screen.findAllByText(pt.cultivars.emptyState)).toHaveLength(1)
})
```

Read `CultivarsTable.test.tsx:169` and `:181`, whose comments already describe the loading behaviour, and update both in this commit.

- [ ] **Step 3: Run it**

Run: `cd admin && npx vitest run src/features/cultivars/components/CultivarsTable.test.tsx`
Expected: FAIL with `expected length 2 to be 1` — both copies are in the DOM today, one hidden by a responsive `display`. If it passes at 1, the responsive split unmounts rather than hides; say so and keep the test as the guard.

- [ ] **Step 4: Migrate `CultivarsTable`**

- `:121` `LoadingSpinner` → `LoadingState` with the table's geometry (three columns, `density.row`).
- `:245-246` and `:271-272` the two glyph `Box` + `Text` blocks → `EmptyState`, one per branch. `:15` fix the imports.
- `:261-263` the three `Table.ColumnHeader fontSize="xs" fontWeight="700" textTransform="uppercase" letterSpacing="wide"` → `textStyle="label"`, weight and tracking deleted, `textTransform` kept.
- `:197` `fontSize="sm" fontWeight="semibold" color={{ _light: "pasture.800", _dark: "pasture.200" }}` → `textStyle="body" color="primary"`. Check `primary`'s contrast on `surface` in both modes before accepting it; if it fails, use `text` and report.
- `:285` `fontSize="sm" fontWeight="500"` → `textStyle="body"`. `:306` `fontSize="sm"` → `textStyle="body"`.
- `:314` the BRS badge `borderRadius="full" fontWeight="600"` → keep `full`, weight deleted, add `textStyle="label"`.
- `:182` `borderRadius="lg"` → `control`; `:255` `borderRadius="2xl"` → `surface`; `:211`/`:220`/`:325`/`:334` `borderRadius="md"` → `control`; `:299` `full` stays.

- [ ] **Step 5: Migrate the dialog and the drawer**

- `CultivarDialog:117` `borderRadius="2xl"` → `surface`; `:158` `fontSize="sm"` → `textStyle="body"`; `:182` `fontSize="xs"` (help text) → `textStyle="bodySm"`. Move its label/help/error blocks onto `FormField`. This dialog owns the species field and the genus derivation — **do not touch that logic**, only its presentation.
- `index.tsx:86` `fontWeight="700" fontSize="md"` → `textStyle="cardTitle"`, both deleted. `:90` `Badge fontSize="10px"` → `textStyle="label"`, and its `pasture.100/800` + `pasture.700/200` pair → `primaryContainer`/`onPrimaryContainer`. `:95` `fontSize="xs"` → `textStyle="bodySm"`. `:100` `fontWeight="600"` on the button → `textStyle="label"`, `borderRadius="full"` stays.
- `DetailsView.tsx:20` `borderRadius="full"` stays; `:27` `fontWeight="600" fontSize="sm"` → `textStyle="body"`; `:28` `fontSize="xs"` → `textStyle="bodySm"`. Lines 27-28 are a hand-rolled empty state ("no details") — replace the pair with `EmptyState` if its anatomy fits the 48px circle above it; if it does not, keep the markup and say why.
- `DetailsForm.tsx:29,33,51` and `primitives.tsx:79,86,139` `Input size="sm" borderRadius="md"` → `borderRadius="control"`; `size="sm"` is density, not type, and stays.
- `primitives.tsx:35,43,49,84` `fontSize="sm"` → `textStyle="body"`, `fontWeight` deleted. `:106`/`:131` `fontSize="11px" fontWeight="700"` → `textStyle="label"`. `:110-111`/`:135-136` `borderRadius="full"` on the progress bars stays.

The drawer is a modal surface with its own budget: `cardTitle`, `body`, `bodySm`, `label`. Four.

- [ ] **Step 6: Run tests**

Run: `cd admin && npx vitest run src/features/cultivars`
Expected: PASS.

- [ ] **Step 7: Append to the allowlist and verify**

Add all six component paths. Run: `cd admin && npm run check:tokens` → clean across 20 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 8: Commit**

```bash
git commit -m "refactor(admin): migrate the cultivars screen and details drawer" -- admin/src/features/cultivars/components/CultivarsTable.tsx admin/src/features/cultivars/components/CultivarDialog.tsx admin/src/features/cultivars/components/CultivarDetailsDrawer/index.tsx admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsView.tsx admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsForm.tsx admin/src/features/cultivars/components/CultivarDetailsDrawer/primitives.tsx admin/src/features/cultivars/components/CultivarsTable.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark. Open the details drawer over the table — that is a dismissable layer opening over another surface, the shape that has produced seven browser-only defects on this branch. Check the genus filter's subheader (Task 7's change) against the drawer's section labels (this task's ruling) side by side: they are the same 12px and should not read as two different systems. Also open `CultivarDialog` and check the species field.

---

### Task 10 (Unit 6): `/standards` — `StandardsPage`, `StandardsSection`, `PmsGrid`, and two dialogs

`StandardsSection` carries 24 hand-picked palette steps in 236 lines, the densest colour debt in `admin/` outside `ProfilePage`. `StandardsPage` also owns the cross-brand search added during the partner-status batch.

**Files:**
- Modify: `admin/src/features/standards/components/StandardsPage.tsx:8,108,113`
- Modify: `admin/src/features/standards/components/StandardsSection.tsx`
- Modify: `admin/src/features/standards/components/PmsGrid.tsx`
- Modify: `admin/src/features/standards/components/StandardDialog.tsx`
- Modify: `admin/src/features/standards/components/RenameStandardDialog.tsx`
- Modify: `admin/src/features/standards/components/StandardsPage.test.tsx`, `PmsGrid.test.tsx`, `StandardDialog.test.tsx`, `RenameStandardDialog.test.tsx`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: the grid pattern from Task 8, the `FormField` findings from Tasks 8-9.
- Produces: nothing.

- [ ] **Step 1: Enumerate the sites**

Run from `admin/src`:

```bash
grep -nE 'fontSize=|borderRadius=|rounded=|fontWeight=|letterSpacing=|(pasture|gray|red|warning)\.[0-9]|LoadingSpinner' features/standards/components/*.tsx
```

Write the mapping out before editing, applying spec §9.2 and the global constraints. Nothing in this unit needs a new rule; if you think it does, stop and report rather than inventing one.

- [ ] **Step 2: Write the failing test**

`StandardsPage:108` is the fifth and last `LoadingSpinner` grid site.

```tsx
it('shows a skeleton rather than a spinner while the standards load', () => {
    render(<StandardsPage />)
    expect(screen.getAllByTestId('skeleton-row').length).toBeGreaterThan(0)
    expect(document.querySelector('.chakra-spinner')).toBeNull()
})
```

Same caveat as Task 8: `LoadingState` renders `role="status"` labelled `'Carregando…'`, so a negative `getByRole('status')` assertion matches the replacement, not the spinner. Follow `StandardsPage.test.tsx`'s existing mocking style.

- [ ] **Step 3: Run it**

Run: `cd admin && npx vitest run src/features/standards/components/StandardsPage.test.tsx`
Expected: FAIL — the spinner is still there.

- [ ] **Step 4: Migrate**

- `:108` `LoadingSpinner` → `LoadingState`; `:113` the `fontSize="40px"` glyph `Box` and its sibling `Text` → `EmptyState`; `:8` fix imports. After this commit, `grep -rn LoadingSpinner admin/src --include=*.tsx` must show only `GuestRoute`, `ProtectedRoute` and `LoadingSpinner.tsx` itself. Check it.
- Both dialogs' label/help/error blocks → `FormField`. `RenameStandardDialog` is the smallest dialog in the app and the cleanest place to confirm the primitive's `aria-describedby` wiring; assert that association in its test.
- Every `pasture.*` / `gray.*` / `red.*` step → a semantic role. `StandardsSection`'s 24 are the bulk of this task's work.
- Each of the five files stays inside four roles. `PmsGrid`'s numeric columns are `body`, not `metric` — `metric` has no consumer in `admin/` and must not gain one.

- [ ] **Step 5: Run tests**

Run: `cd admin && npx vitest run src/features/standards`
Expected: PASS.

- [ ] **Step 6: Append to the allowlist and verify**

Add all five component paths. Run: `cd admin && npm run check:tokens` → clean across 25 files.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 7: Commit**

```bash
git commit -m "refactor(admin): migrate the standards screen and its dialogs" -- admin/src/features/standards/components/StandardsPage.tsx admin/src/features/standards/components/StandardsSection.tsx admin/src/features/standards/components/PmsGrid.tsx admin/src/features/standards/components/StandardDialog.tsx admin/src/features/standards/components/RenameStandardDialog.tsx admin/src/features/standards/components/StandardsPage.test.tsx admin/src/features/standards/components/PmsGrid.test.tsx admin/src/features/standards/components/StandardDialog.test.tsx admin/src/features/standards/components/RenameStandardDialog.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark. Exercise the cross-brand search, open both dialogs, and check `PmsGrid`'s numeric columns for alignment — `body` is not tabular by default and a column of numbers that jitters is a real defect the suite cannot see.

---

### Task 11 (Unit 7): `/partners` and `/brands`

Two routes, four files, 102 hand-picked palette steps between them, and the three `admin/` sites that adopt `brandPlate` from Task 3. `PartnerBrandFormDialog` at 548 lines is the second-largest file in `admin/`.

**Files:**
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx` (incl. `:188` spinner, `:222` glyph, `:249` plate)
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx` (incl. `:166` spinner, `:213` glyph, `:32`, `:239`, `:266` plates)
- Modify: `admin/src/features/partners/components/PartnerDialog.tsx`
- Modify: `admin/src/features/partners/components/PartnerBrandFormDialog.tsx`
- Modify: `admin/src/features/partners/components/PartnersGrid.test.tsx:151`, `BrandsGrid.test.tsx`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: `brandPlate`/`onBrandPlate` from Task 3; the grid pattern from Task 8.
- Produces: the ruling on whether `PartnerBrandFormDialog` is split.

- [ ] **Step 1: Decide the split, and record it**

`PartnerBrandFormDialog` is 548 lines. Judge from inside the file: does it contain two or more independently-nameable sections with their own state (a partner block and a brand block, an image-upload block), or is it one long form? A split that does not reduce anything is churn — the `CultivarDetails` ruling from P5b, where a 430-line file was deliberately left whole. Write the ruling and its reason into your report either way. If you split, the new files go beside it in the same directory and are exported from the feature barrel (nothing here is `lazy()`-loaded).

- [ ] **Step 2: Write the failing test**

The plates are the substantive visual change and the only one a test can reach.

```tsx
it('puts uploaded brand art on the shared plate role rather than a hardcoded grey', () => {
    render(<BrandsGrid />) // with one brand that has a logo, per this file's mocking style
    const plate = screen.getByTestId('brand-logo-plate')
    expect(plate).toHaveStyle({ background: 'var(--chakra-colors-brand-plate)' })
})
```

Chakra's generated CSS var name may differ — read one off the rendered DOM first and assert the real one. If asserting the var proves brittle, assert instead that no element in the tree carries an inline `gray.200`, which is the actual regression being guarded.

- [ ] **Step 3: Run it**

Run: `cd admin && npx vitest run src/features/partners/components/BrandsGrid.test.tsx`
Expected: FAIL — the plate is `gray.200` today.

- [ ] **Step 4: Migrate both grids**

- `PartnersGrid:188` and `BrandsGrid:166` `LoadingSpinner` → `LoadingState` with each grid's card geometry. Update `PartnersGrid.test.tsx:151`, whose comment names the spinner.
- `PartnersGrid:222` and `BrandsGrid:213` the `fontSize="40px"` glyph `Box` blocks → `EmptyState`. `BrandsGrid:32` is a `fontSize="24px"` glyph in what looks like a per-card placeholder rather than a page-level empty state — read it before deciding; if it is a card-level placeholder it keeps its markup and moves to `boxSize`, not `EmptyState`.
- `PartnersGrid:249`, `BrandsGrid:239` and `BrandsGrid:266` `bg="gray.200"` → `bg="brandPlate"`. These are unconditional today, unlike `app/`'s, which are gated on a logo existing — check whether the plate should be gated here too, and report what you find rather than changing behaviour silently.
- Every remaining `pasture.*` / `gray.*` step → a semantic role. 65 sites across the two grids.
- Type and radii per spec §9.2. Four roles per file.

- [ ] **Step 5: Migrate both dialogs**

Label/help/error blocks → `FormField`. `PartnerBrandFormDialog` is the biggest form in either app and the real test of the primitive; if it does not fit, fix `FormField` in this commit and note that Tasks 8-10's consumers may need a follow-up.

- [ ] **Step 6: Run tests**

Run: `cd admin && npx vitest run src/features/partners`
Expected: PASS.

- [ ] **Step 7: Append to the allowlist and verify**

Add all four (or more, if split) component paths. Run: `cd admin && npm run check:tokens`.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 8: Commit**

```bash
git commit -m "refactor(admin): migrate the partners and brands screens" -- admin/src/features/partners/components/PartnersGrid.tsx admin/src/features/partners/components/BrandsGrid.tsx admin/src/features/partners/components/PartnerDialog.tsx admin/src/features/partners/components/PartnerBrandFormDialog.tsx admin/src/features/partners/components/PartnersGrid.test.tsx admin/src/features/partners/components/BrandsGrid.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark, **with a brand that has a real uploaded logo**. The plate change is only judgeable against real artwork; a placeholder proves nothing. Also check the partner active/inactive toggle from the partner-status batch still reads correctly after the palette roles land — it was tuned by hand and this task overrides that tuning.

---

### Task 12 (Unit 8): the account surface — `ProfilePage` and its three dialogs

`ProfilePage` is 642 lines with 20 type sites, 11 radii and 45 hand-picked palette steps — the largest single file in `admin/` and the largest colour debt in the app. It is also the surface `CLAUDE.md` says must stay structurally identical to `app/`'s: identity block, rows pushing to detail panes, separated sign out, muted legal footer.

**Files:**
- Modify: `admin/src/features/auth/components/ProfilePage.tsx`
- Modify: `admin/src/features/auth/components/DeleteAccountDialog.tsx:19` and its 10 palette steps
- Modify: `admin/src/features/auth/components/StepDownDialog.tsx:19`
- Modify: `admin/src/features/auth/components/RemoveAvatarDialog.tsx:19`
- Modify: `admin/src/features/auth/components/ProfilePage.test.tsx`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: `FormField`; the `AuthCard` from Task 6 is **not** used here — this page renders inside the shell.
- Produces: the ruling on whether `ProfilePage` is split.

- [ ] **Step 1: Decide the split, and record it**

642 lines. Same test as Task 11: independently-nameable sections with their own state, or one long page? The likely seams are the identity/avatar block, the password block, and the danger-zone block. If a split reduces the file to parts a reader can hold at once, do it; if it just moves lines, do not. Record the ruling and the reason.

`ProfilePage:293` also carries a nested `minH="100vh"` **inside** the shell — spec §6 lists it. It becomes `minH="full"`. The full-screen pages in Task 6 keep theirs; this one is wrong.

- [ ] **Step 2: Write the failing test**

The page's structural contract is the thing worth guarding through a 45-site colour rewrite:

```tsx
it('keeps sign out separated from the account rows', async () => {
    renderApp('/profile') // this page needs auth; follow ProfilePage.test.tsx's existing setup
    const signOut = await screen.findByRole('button', { name: /sair/i })
    expect(signOut).toBeInTheDocument()
    // Sign out must not sit inside the rows group — it is the one destructive
    // action on the surface and shares no container with navigation rows.
    expect(signOut.closest('[data-account-rows]')).toBeNull()
})
```

Read the real markup first: if there is no `data-account-rows` hook, add one as part of the migration rather than asserting on a class name.

- [ ] **Step 3: Run it**

Run: `cd admin && npx vitest run src/features/auth/components/ProfilePage.test.tsx`
Expected: FAIL on the missing hook, or PASS if an equivalent already exists — in which case confirm non-vacuously by temporarily moving the button inside the group.

- [ ] **Step 4: Migrate**

- `:293` `minH="100vh"` → `minH="full"`.
- The three dialogs' `:19` `Dialog.Title fontSize="lg" fontWeight="semibold"` → `textStyle="cardTitle"`, both props deleted.
- `DeleteAccountDialog`'s 10 palette steps are the destructive-action colours — use `danger`, `danger.hover`, `danger.active`, `onDanger`, `dangerContainer` and `onDangerContainer`, never a raw `red.*` or `danger.600`. There is no `error` role.
- `:337` `fontSize="xl"` is inside the shell, so it is **not** a `pageTitle` candidate — read the context and map it to `sectionTitle` or `cardTitle` by what it labels.
- `:508` `bg={i < strength ? colors[strength - 1] : { _light: "gray.200", _dark: "gray.700" }}` is the password-strength meter. Its `colors` array is hand-picked by definition. The empty-segment pair is exactly `border`'s value in both modes, so use `border`. The filled ramp maps onto the roles that already exist: `danger` → `warning` → `success`. **`success` is a real role** (deliberately identical to `primary`, since the brand colour is green) — there is no gap here to report and no token to add.
- Everything else per spec §9.2 and the global constraints. Four roles for the page; each dialog is its own surface.

- [ ] **Step 5: Run tests**

Run: `cd admin && npx vitest run src/features/auth`
Expected: PASS.

- [ ] **Step 6: Append to the allowlist and verify**

Add the four (or more, if split) component paths. Run: `cd admin && npm run check:tokens`.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 7: Commit**

```bash
git commit -m "refactor(admin): migrate the profile page and its dialogs" -- admin/src/features/auth/components/ProfilePage.tsx admin/src/features/auth/components/DeleteAccountDialog.tsx admin/src/features/auth/components/StepDownDialog.tsx admin/src/features/auth/components/RemoveAvatarDialog.tsx admin/src/features/auth/components/ProfilePage.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390 and 1440, light and dark. Open all three dialogs. Drive the password-strength meter through every step and check each colour in both modes. Compare the page side by side with `app/`'s `AccountPanel` — same structure, different content, per `CLAUDE.md`'s locked decision.

---

### Task 13 (Unit 9): the shell — `Header`, `Sidebar`, `MobileNav`, `AccountSurface`

Last, as P5b did it, so every screen it frames is already migrated. `Header` and `Sidebar` were both reworked during the partner-status batch (the 52px top app bar, the collapsing page actions, the account row's `asChild` fix), so this is token migration on recent work, not recomposition.

`PageHeaderContext.tsx` and `components/ui/HeaderActionOverlay.tsx` carry no `fontSize` and no radius. Verify by grep and add them to the allowlist without editing them — a file that is already clean belongs under the guard.

**`NavigationIndicator.tsx` is not clean, and neither is its caller.** `admin/`'s version takes `borderRadius: string` and drops it straight into a `motion.div` style; `MobileNav.tsx:55` calls it as `<NavigationIndicator borderRadius="16px" />`. That raw px is the P5b `motion` defect's *workaround*, not its fix — `motion` rewrites `borderRadius` inline on every layout-projection frame and parses it as a number, so a `var(--chakra-radii-*)` reads as 0 and the pill renders square, and hardcoding `16px` sidesteps the token instead of resolving it. `app/src/components/layout/NavigationIndicator.tsx` already has the real fix: it takes a token name and resolves it with `useToken('radii', radius)` before handing it to `motion`. Mirror that here. The guard will fail on `borderRadius="16px"` the moment `MobileNav.tsx` joins the allowlist, so this is not optional.

**Files:**
- Modify: `admin/src/components/layout/Header.tsx:109` and its 8 palette steps, 3 radii
- Modify: `admin/src/components/layout/Sidebar.tsx:106,271` and its 5 type sites, 5 radii, 10 palette steps
- Modify: `admin/src/components/layout/MobileNav.tsx:55` (1 radius, the raw `16px` below)
- Modify: `admin/src/components/layout/NavigationIndicator.tsx`
- Modify: `admin/src/components/layout/AccountSurface.tsx` (1 radius)
- Modify: `admin/src/components/layout/Header.test.tsx`, `Sidebar.test.tsx`, `MobileNav.test.tsx`, `AccountSurface.test.tsx`
- Modify: `admin/scripts/migrated-files.json`

**Interfaces:**
- Consumes: everything above.
- Produces: nothing.

- [ ] **Step 1: Write the failing test**

The shell's one type decision worth guarding is the header title, which was a real P5b defect in `app/`: Task 9 there moved it to `cardTitle` and it read a step below the card titles beneath it, which no test caught even though it was assertable.

```tsx
it('renders the page title one step above the card titles beneath it', () => {
    renderApp('/cultivars')
    const title = screen.getByRole('heading', { name: /cultivares/i })
    expect(title).toHaveStyle({ fontSize: 'var(--chakra-font-sizes-...)' })
})
```

Assert the real resolved value — read it off the DOM once and pin it — or assert the `textStyle` attribute if the markup exposes it. **Do not skip this test.** The equivalent slip in `app/` was assertable and simply never asserted, and it is named in `CLAUDE.md` for that reason. `sectionTitle` is the expected role: the 52px row cannot hold `pageTitle`'s 30px.

- [ ] **Step 2: Run it**

Run: `cd admin && npx vitest run src/components/layout/Header.test.tsx`
Expected: FAIL, naming the current value.

- [ ] **Step 3: Migrate**

- `Header:109` `fontSize="2xs"` → `textStyle="label"` (the floor). The page title → `textStyle="sectionTitle"`. The header stays `position="relative"` — `HeaderActionOverlay` depends on it.
- `Sidebar:106` `fontSize="10px"` and `:271` `fontSize="11px"` → `textStyle="label"`. Its remaining three type sites per §9.2.
- All 18 palette steps across `Header` and `Sidebar` → semantic roles.
- Radii: `control` for controls, `surface` for surfaces, `full` where it is already full.
- `NavigationIndicator.tsx` changes shape: read `app/src/components/layout/NavigationIndicator.tsx:1,13` and copy its approach — take a radii **token name** as the prop, resolve it with `const [value] = useToken('radii', radius)`, and pass `value` into the `motion.div` style. Then change `MobileNav.tsx:55` from `borderRadius="16px"` to the token whose value is 16px: check `tokens.ts` for `indicator` and `indicatorLarge` and pick the one that measures 16px rather than assuming which. If neither is 16px, use the nearer and report the pixel delta — do not add a third indicator radius.
- `MdStraighten` at the sidebar's 18px reads like a battery (spec §6). Take one look. A size change is preferred to a third glyph; if neither helps, leave it and report.

- [ ] **Step 4: Run the full suite**

Run: `cd admin && npx vitest run`
Expected: PASS.

- [ ] **Step 5: Append to the allowlist and verify**

Add `Header.tsx`, `Sidebar.tsx`, `MobileNav.tsx`, `AccountSurface.tsx`, `NavigationIndicator.tsx`, plus the two already-clean files (`PageHeaderContext.tsx`, `components/ui/HeaderActionOverlay.tsx`).

Run: `cd admin && npm run check:tokens`.
Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 6: Commit**

```bash
git commit -m "refactor(admin): migrate the shell onto the token vocabulary" -- admin/src/components/layout/Header.tsx admin/src/components/layout/Sidebar.tsx admin/src/components/layout/MobileNav.tsx admin/src/components/layout/NavigationIndicator.tsx admin/src/components/layout/AccountSurface.tsx admin/src/components/layout/Header.test.tsx admin/src/components/layout/Sidebar.test.tsx admin/src/components/layout/MobileNav.test.tsx admin/src/components/layout/AccountSurface.test.tsx admin/scripts/migrated-files.json
```

**GATE:** 390, 768, 1024 and 1440, light and dark — the shell is the one thing that changes shape at every breakpoint. Check the header's collapsing action overlay (open it and dismiss it, at 390), the sidebar's account row and its sign-out button, the nav indicator's corner radius on both nav variants, and `MdStraighten`. The overlay is a dismissable-layer surface and is already listed in `docs/STATUS.md` as owing a browser check.

---

### Task 14: Close P5c

**Files:**
- Modify: `docs/STATUS.md`
- Modify: `CLAUDE.md` (only if a standing rule changed)

**Interfaces:**
- Consumes: every ruling recorded in Tasks 5-13.
- Produces: nothing.

- [ ] **Step 1: Prove the acceptance criteria**

Run and paste the real output into your report — do not assert from memory:

```bash
grep -rn 'fontSize=' admin/src --include=*.tsx | grep -v '\.test\.tsx'
grep -rnE 'borderRadius="(sm|md|lg|xl|2xl|3xl)"|rounded="' admin/src --include=*.tsx | grep -v '\.test\.tsx'
grep -rn 'LoadingSpinner' admin/src --include=*.tsx | grep -v '\.test\.tsx'
cd admin && npm run check:tokens
```

Expected: the first two empty; the third showing only `GuestRoute`, `ProtectedRoute` and `LoadingSpinner.tsx`; the guard clean across every migrated file. Anything left over is either a task that was not finished or a deliberate exemption — if it is the latter, it must already be written down in a task report, and if it is not, it is the former.

Then `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full` and the same for `app`.

- [ ] **Step 2: Delete `WorkInProgress`**

`admin/src/components/common/WorkInProgress.tsx` (6.2KB) has no reference anywhere except its own barrel export — same disposition as `ScrollToTopButton` in P5a. Confirm first:

Run: `grep -rn "WorkInProgress" admin/src`
Expected: only `WorkInProgress.tsx` and `components/common/index.ts:3`.

Delete the file and the export line. It is left to the end deliberately: if any unit turns out to need it, this step simply does not happen.

Run: `.claude/skills/run-sator/scripts/verify-frontend.sh admin --full`

- [ ] **Step 3: Update `docs/STATUS.md`**

Replace the "P5c, `admin/` screens, has no plan yet" bullet under "Still owed" with a `### Landed: P5c` section recording: what shipped, the rulings taken inside the phase (`primitives.tsx`'s labels, the two split decisions, the `AppSelect` subheader's tracking, any semantic-role gap reported by a task), and what remains owed. Close the `logoPlate`/`brandPlate` and `recipes.ts` items in the P5b "Still owed" list — Tasks 3 and 4 did those.

Also record honestly what was **not** done: `app/`'s `GeneratePDFDialog` → `PdfPreviewDialog` handoff and the P5b Task 9 screenshot gate are still open and P5c does not touch them.

- [ ] **Step 4: Commit**

```bash
git commit -m "docs: record P5c as landed" -- docs/STATUS.md admin/src/components/common/WorkInProgress.tsx admin/src/components/common/index.ts
```

---

## Self-review notes

Checked against spec §9 on 2026-08-14:

- §9.1's ten units all have a task: Unit 0 is split across Tasks 2, 3, 4 and 14 Step 2 because each is independently rejectable; units 1-9 are Tasks 5-13.
- §9.2's mapping is stated once in Global Constraints and referenced, not restated, per task.
- §9.3's five `LoadingSpinner` sites are covered: `UsersTable` (Task 8), `CultivarsTable` (Task 9), `StandardsPage` (Task 10), `PartnersGrid` and `BrandsGrid` (Task 11). Task 14 verifies none remain.
- The `MdStraighten` look (spec §6) is in Task 13; the nested `100vh` at `ProfilePage:293` (spec §6) is in Task 12.
- Task 1 was added beyond the spec: the harness defect was found in P5a, deferred, and blocks i18n-sensitive assertions in nine units.
- Two things the spec does not mandate and this plan adds, both with stated reasons: `AuthCard` (Task 6, six-fold existing repetition) and Task 4's ruling that the recipes' two responsive `fontSize` values collapse to a single role.

### Corrections from two verification passes against the tree

Recorded so nobody re-derives them. Every one of these was wrong in the first draft:

1. **`semantic.ts` has no `error` role.** The destructive role is `danger`, with `danger.hover/.active`, `onDanger`, `dangerContainer`, `onDangerContainer`. Tasks 6 and 12 named `error`/`errorContainer`, which do not exist.
2. **`success` exists**, deliberately identical to `primary`. Task 12's password meter had a "report the gap if there is no success role" instruction for a gap that is not there.
3. **`primary.hover` and `primary.active` exist.** Task 6's "use the base role if hover/active is missing" fallback was unnecessary.
4. **`LoadingState` renders `role="status"` with `aria-label` `'Carregando…'`.** The obvious "no spinner" assertion in Tasks 8 and 10 matched the *replacement*, so both tests would have passed before the change and failed after. They now assert `data-testid="skeleton-row"` and `.chakra-spinner` instead.
5. **`EmptyState.title` is required and every `emptyState` i18n key is already a full sentence.** The plan now rules once, in Task 8, that the existing key becomes `title` with no `description` and no new copy invented.
6. **`MarkdownViewer` takes children, not a `content` prop.** Task 5's test would not have compiled.
7. **`AppSelect`'s props are `options`/`groups` with required `placeholder` and `label`, and the sentinel is `emptyOptionLabel`.** Task 7's test used a non-existent `items` prop.
8. **`theme.test.ts` uses `system.tokens.getByName('colors.x')`**, not `categoryMap`. Task 3's test used the wrong API.
9. **`admin/scripts/` does not exist**, so Task 2's `cp` needed a `mkdir -p`. The guard itself needs no code change — it resolves its own root — and its spacing scale includes `0`.
10. **`app-ci.yml`'s step is named "Check migrated design tokens"** and sits between "Set up env" and "Run tests"; the job already sets `working-directory: admin`.
11. **`MobileNav.tsx:55` passes `borderRadius="16px"` into `NavigationIndicator`**, which hands it straight to a `motion.div`. The first draft called `NavigationIndicator.tsx` already-clean and told Task 13 to add it to the allowlist unedited — the guard would have failed on the raw px, and the token was being sidestepped rather than resolved. `app/`'s `useToken` fix has to be mirrored.
12. `LegalPage`'s title is `<Heading size={{ base: "xl", md: "2xl" }}>` at `:65-69` and its panel uses Chakra's `bg.panel` at `:75`; the `rounded="lg"` is at `:76`, not `:75`.
