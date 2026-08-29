# P2.5 — Visual Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Land every token-level ruling from the visual direction spec so that P3's
shell, P4's account sheet and P5's screen sweep are all built against the final
foundation instead of Chakra's inherited defaults.

**Architecture:** All changes live in each app's `src/theme/` module, its
`index.html`, its `vite.config.ts`, and its icon imports. No component is
restyled here — this task set only makes the correct tokens *exist* and removes
the things that would silently contradict them. Screen migration is P5.

**Tech Stack:** Vite + React 19 + TypeScript + Chakra UI v3, vitest, `react-icons`,
`@fontsource-variable/inter`, GitHub Actions.

## Global Constraints

- **Source spec:** `docs/superpowers/specs/2026-08-03-visual-direction-design.md`.
  Where this plan and the spec disagree, the spec wins — report the conflict
  rather than guessing.
- **`app/src/theme/tokens.ts`, `semantic.ts` and `springs.ts` are byte-identical
  across both apps and guarded by `.github/workflows/design-tokens-ci.yml`.**
  Edit `app/`'s copy, then `cp app/src/theme/<file>.ts admin/src/theme/<file>.ts`.
  Never hand-edit both — they will drift on whitespace.
- `theme.test.ts` is also kept byte-identical, by convention, and Task 8 adds the
  CI step that enforces it. Copy it the same way.
- `recipes.ts` is **deliberately not** byte-identical and is not guarded. Edit
  each app's copy separately.
- Test command in either app: `npm test` (`vitest run`). Single file:
  `npm test -- src/theme/theme.test.ts`.
- Build check in either app: `npm run build` (runs `tsc -b` first).
- Comments explain *why*, never *what*, and only where non-obvious.
- Never commit to `main`. Never push. Work stays on `development`.
- Do not restyle components. If a task tempts you into a component file that
  isn't listed, stop — that is P5.

---

## File Structure

| File | Responsibility | Tasks |
|---|---|---|
| `app/src/theme/tokens.ts` (+ `cp` to admin) | Primitive scales: colour ramps, fonts, weights, type scale, radii, spacing, sizes, motion | 1, 2, 3 |
| `app/src/theme/semantic.ts` (+ `cp` to admin) | Role mapping and shadows | 4 |
| `app/src/theme/index.ts`, `admin/src/theme/index.ts` | `globalCss` and system assembly | 1, 5 |
| `app/src/theme/theme.test.ts` (+ `cp` to admin) | Token resolution and contrast assertions | 1–5 |
| `app/index.html`, `admin/index.html` | Remove the inline font stack | 1 |
| `app/vite.config.ts`, `admin/vite.config.ts` | Drop the now-dead Google Fonts runtime cache | 1 |
| `app/src/main.tsx`, `admin/src/main.tsx` | Font stylesheet import | 1 |
| `app/src/theme/recipes.ts`, `admin/src/theme/recipes.ts` | Retarget numeric shadows at role names | 4 |
| 12 files in `app/src`, 20 in `admin/src` | Icon imports | 6, 7 |
| `.github/workflows/design-tokens-ci.yml` | Drift and icon-family guards | 8 |

---

### Task 1: Inter Variable replaces the system font stack

**Files:**
- Modify: `app/package.json`, `admin/package.json` (add dependency)
- Modify: `app/src/main.tsx`, `admin/src/main.tsx`
- Modify: `app/src/theme/tokens.ts` → `cp` to `admin/src/theme/tokens.ts`
- Modify: `app/src/theme/index.ts:13-14`, `admin/src/theme/index.ts` (same lines)
- Modify: `app/index.html:40`, `admin/index.html:40`
- Modify: `app/vite.config.ts:65-75`, `admin/vite.config.ts` (same rule, if present)
- Test: `app/src/theme/theme.test.ts` → `cp` to `admin/src/theme/theme.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces: `tokens.fonts.body`, `tokens.fonts.heading`, and
  `tokens.fontWeights.{label,metric,section}` — Task 2's type scale references
  the weights by name.

**Context for the implementer.** The spec requires the *variable* build, not
static weights: Task 2 uses 550, 620 and 650, which exist only on a continuous
weight axis. `@fontsource-variable/inter` ships exactly that. Offline needs no
new config — `app/vite.config.ts:42` already has `woff2` in the Workbox
`globPatterns`, so the font is precached from the build output automatically.
Once the font is local the app never contacts `fonts.googleapis.com`, so the
runtime-caching rule for that host becomes dead code and goes.

- [ ] **Step 1: Install the font in both apps**

```bash
cd app && npm install @fontsource-variable/inter@^5.3.0
cd ../admin && npm install @fontsource-variable/inter@^5.3.0
```

- [ ] **Step 2: Write the failing test**

Add to `app/src/theme/theme.test.ts`, inside the `describe('theme system')` block:

```ts
  it('resolves the Inter Variable font stack with a system fallback', () => {
    const body = system.token('fonts.body')
    expect(body).toContain('Inter Variable')
    // The fallback matters more than usual: the font is precached but a cold
    // first load still paints before it arrives.
    expect(body).toContain('system-ui')
    expect(system.token('fonts.heading')).toBe(body)
  })

  it('resolves the off-scale weights the type scale needs', () => {
    // 550/620/650 sit between the round hundreds every framework ships. They
    // only render correctly on a variable face.
    expect(system.token('fontWeights.label')).toBe('550')
    expect(system.token('fontWeights.metric')).toBe('620')
    expect(system.token('fontWeights.section')).toBe('650')
  })
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: FAIL — `system.token('fonts.body')` returns `undefined`.

- [ ] **Step 4: Add the tokens**

In `app/src/theme/tokens.ts`, inside the `tokens` object, after `colors`:

```ts
  fonts: {
    body: { value: "'Inter Variable', system-ui, -apple-system, sans-serif" },
    heading: { value: "'Inter Variable', system-ui, -apple-system, sans-serif" },
  },

  // Between the round hundreds Chakra ships. Only renderable on a variable
  // face, which is why the fontsource package must be the Variable build.
  fontWeights: {
    label: { value: "550" },
    section: { value: "650" },
    metric: { value: "620" },
  },
```

- [ ] **Step 5: Import the stylesheet in both apps**

At the top of `app/src/main.tsx` and `admin/src/main.tsx`, above the other
imports:

```ts
import '@fontsource-variable/inter/latin.css'
```

- [ ] **Step 6: Point `globalCss` at the token**

In `app/src/theme/index.ts` and `admin/src/theme/index.ts`, replace lines 13-14:

```ts
      fontFamily: "body",
```

- [ ] **Step 7: Remove the inline stack from both HTML files**

Delete the `font-family:` declaration at `app/index.html:40` and
`admin/index.html:40`. The theme is now the single source; leaving it means the
splash screen and the app disagree for one frame.

- [ ] **Step 8: Delete the dead Google Fonts cache rule**

Remove the `runtimeCaching` entry whose `urlPattern` is
`/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i` from
`app/vite.config.ts` (lines 65-75) and from `admin/vite.config.ts` if the same
rule is present there. Leave the `request.destination === 'font'` rule — it now
covers the self-hosted file on a runtime miss.

- [ ] **Step 9: Sync the guarded files and run everything**

```bash
cp app/src/theme/tokens.ts admin/src/theme/tokens.ts
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
cd app && npm test && npm run build
cd ../admin && npm test && npm run build
```

Expected: all PASS, both builds succeed, and
`diff app/src/theme/tokens.ts admin/src/theme/tokens.ts` is empty.

- [ ] **Step 10: Commit**

```bash
git add app admin
git commit -m "feat(app,admin): adopt Inter Variable as the single type source"
```

---

### Task 2: Seven-role type scale replaces M3's fifteen

**Files:**
- Modify: `app/src/theme/tokens.ts:105-161` → `cp` to admin
- Test: `app/src/theme/theme.test.ts:105-112` (the existing `body.large` assertion) → `cp` to admin

**Interfaces:**
- Consumes: `tokens.fontWeights.{label,metric,section}` from Task 1.
- Produces: seven flat `textStyle` names — `pageTitle`, `sectionTitle`,
  `cardTitle`, `body`, `bodySm`, `label`, `metric`. P3, P4 and P5 consume these
  by name.

**Context for the implementer.** The existing 15 M3 styles have **zero
consumers** — verify that before deleting, with
`grep -rn "textStyle" app/src admin/src`. If the grep returns anything other
than the theme module and its test, stop and report: the plan assumed a clean
removal. The M3 values are tuned for Roboto and read thin in Inter, which is
why they are replaced rather than subset. Names are flat, not nested — `metric`
has no size variants by design.

- [ ] **Step 1: Confirm the old scale is unused**

Run: `grep -rn "textStyle" app/src admin/src`
Expected: matches only in `src/theme/tokens.ts`, `src/theme/index.ts` and
`src/theme/theme.test.ts`. Anything else is a blocker — report it.

- [ ] **Step 2: Write the failing test**

In `app/src/theme/theme.test.ts`, replace the existing
`it('expands a textStyle into all four type properties', ...)` block entirely with:

```ts
  it('expands every Sator type role into concrete properties', () => {
    expect(system.css({ textStyle: 'cardTitle' })).toEqual({
      fontSize: '1.0625rem',
      lineHeight: '1.5rem',
      fontWeight: '600',
      letterSpacing: '-0.005em',
    })
    for (const role of ['pageTitle', 'sectionTitle', 'cardTitle', 'body', 'bodySm', 'label', 'metric']) {
      const css = system.css({ textStyle: role }) as Record<string, string>
      // An unresolved textStyle silently yields {} rather than throwing, so the
      // presence of a real fontSize is what proves the role exists.
      expect(css.fontSize).toMatch(/rem$/)
      expect(css.lineHeight).toMatch(/rem$/)
    }
  })

  it('gives the metric role tabular figures', () => {
    // The result number recalculates in place; proportional digits make it
    // jitter horizontally as the value changes.
    const css = system.css({ textStyle: 'metric' }) as Record<string, string>
    expect(css.fontVariantNumeric).toBe('tabular-nums')
  })

  it('drops the unused M3 fifteen-style scale', () => {
    // Kept as an assertion rather than a deletion note: a partial revert that
    // reintroduces them would otherwise pass silently.
    expect(system.css({ textStyle: 'body.large' })).toEqual({})
    expect(system.css({ textStyle: 'display.large' })).toEqual({})
  })
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: FAIL on `cardTitle` — the role does not resolve.

- [ ] **Step 4: Replace the type scale**

In `app/src/theme/tokens.ts`, replace the whole `export const textStyles = {...}`
block (currently lines 105-161, including its leading comment) with:

```ts
// Sator's seven type roles. M3's fifteen-style scale was replaced rather than
// subset: its values are tuned for Roboto and its 400-weight display sizes read
// thin in Inter. A screen uses at most four of these — more is a hierarchy
// failure, not richness.
export const textStyles = {
  pageTitle: {
    value: { fontSize: "1.875rem", lineHeight: "2.25rem", fontWeight: "700", letterSpacing: "-0.02em" },
  },
  sectionTitle: {
    value: { fontSize: "1.3125rem", lineHeight: "1.75rem", fontWeight: "650", letterSpacing: "-0.01em" },
  },
  cardTitle: {
    value: { fontSize: "1.0625rem", lineHeight: "1.5rem", fontWeight: "600", letterSpacing: "-0.005em" },
  },
  body: {
    value: { fontSize: "0.9375rem", lineHeight: "1.375rem", fontWeight: "400", letterSpacing: "0em" },
  },
  bodySm: {
    value: { fontSize: "0.8125rem", lineHeight: "1.125rem", fontWeight: "400", letterSpacing: "0.005em" },
  },
  label: {
    value: { fontSize: "0.75rem", lineHeight: "1rem", fontWeight: "550", letterSpacing: "0.02em" },
  },
  // The one role doing product work: the calculated number is the product, and
  // this is the only style allowed to be large inside a result surface.
  metric: {
    value: {
      fontSize: "1.375rem",
      lineHeight: "1.75rem",
      fontWeight: "620",
      letterSpacing: "-0.01em",
      fontVariantNumeric: "tabular-nums",
    },
  },
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: PASS.

- [ ] **Step 6: Sync and verify both apps**

```bash
cp app/src/theme/tokens.ts admin/src/theme/tokens.ts
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
cd app && npm test && npm run build
cd ../admin && npm test && npm run build
```

Expected: all PASS, both builds succeed.

- [ ] **Step 7: Commit**

```bash
git add app admin
git commit -m "feat(app,admin): replace the M3 type scale with Sator's seven roles"
```

---

### Task 3: Sator's own radius scale

**Files:**
- Modify: `app/src/theme/tokens.ts` → `cp` to admin
- Test: `app/src/theme/theme.test.ts` → `cp` to admin

**Interfaces:**
- Consumes: nothing.
- Produces: `radii.control` (8px) and `radii.surface` (14px). P5 migrates the
  126 non-`full` call sites onto them.

**Context for the implementer.** These are **new names, not overrides of
Chakra's `xs`/`md`** — and that is the whole point of the task. `borderRadius="md"`
has 32 existing call sites across the two apps; redefining Chakra's `md` from
6px to 14px would reshape every one of them the instant the token landed, with
no diff at the call site for a reviewer to catch. New names force P5 to migrate
deliberately. **Do not touch any component's `borderRadius` in this task** — the
old values must keep resolving so nothing breaks mid-migration.

- [ ] **Step 1: Write the failing test**

Add to `app/src/theme/theme.test.ts`:

```ts
  it('resolves Sator\'s own radius scale', () => {
    expect(system.token('radii.control')).toBe('8px')
    expect(system.token('radii.surface')).toBe('14px')
  })

  it('leaves Chakra\'s radii resolvable so the migration can be gradual', () => {
    // 32 call sites still say borderRadius="md". Overriding that key instead of
    // adding new names would have reshaped all of them with no reviewable diff.
    expect(system.token('radii.md')).toBeDefined()
    expect(system.token('radii.md')).not.toBe('14px')
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: FAIL — `radii.control` is `undefined`.

- [ ] **Step 3: Add the radii**

In `app/src/theme/tokens.ts`, inside the `tokens` object after `sizes`:

```ts
  // Named by role, not by t-shirt size, so they cannot collide with Chakra's
  // scale — 32 call sites still resolve borderRadius="md" and must keep doing
  // so until P5 migrates them one at a time. 14px is deliberately not a
  // framework default.
  radii: {
    control: { value: "8px" },
    surface: { value: "14px" },
  },
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: PASS.

- [ ] **Step 5: Sync and verify both apps**

```bash
cp app/src/theme/tokens.ts admin/src/theme/tokens.ts
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
cd app && npm test && npm run build
cd ../admin && npm test && npm run build
```

- [ ] **Step 6: Commit**

```bash
git add app admin
git commit -m "feat(app,admin): add Sator's control and surface radii"
```

---

### Task 4: Contrast floor and role-named shadows

**Files:**
- Modify: `app/src/theme/semantic.ts:30` and `:102-128` → `cp` to admin
- Modify: `app/src/theme/recipes.ts:36,70,122,145`
- Modify: `admin/src/theme/recipes.ts:36,70,122`
- Test: `app/src/theme/theme.test.ts` → `cp` to admin

**Interfaces:**
- Consumes: nothing.
- Produces: a `muted` role that is safe on every tonal surface, and
  `shadows.{popover,dialog,drawer}` with real consumers.

**Context for the implementer.** Two separate defects, fixed together because
both live in `semantic.ts` and both were recorded in P2's outcome.

1. Light `muted` is `gray.500`, which measures 3.81:1 on `surfaceContainer.high`
   and 3.27:1 on `.highest`. It is inert only because nothing renders on the
   tonal levels yet — and the visual direction puts content on tonal surfaces
   everywhere. `gray.600` is the fix.
2. `shadows.card` has no consumer under the new direction (cards get tonal
   surface plus a hairline, never a shadow), and the role-named shadows that
   *do* have a job are unused while the recipes still hardcode numeric ones.

**A correction to both the spec and P2's outcome note:** they say the numeric
shadows are `boxShadow: "md"` at `recipes.ts:36,70,122,145`. Line 70 is actually
`boxShadow: "2xl"` (the dialog `content` slot), not `md`. Retarget it at
`dialog` regardless — the line number is right, the value in the note was wrong.

The test computes contrast ratios at runtime from the resolved token values
rather than hardcoding hex, so it stays true if a ramp step is ever retuned.
**If `system.token('colors.gray.600')` returns a `var(...)` string rather than a
hex literal**, read the raw value instead —
`system.tokens.getByName('colors.gray.600')?.value` — and keep the rest of the
test as written. The `expect(muted).toMatch(/^#/)` guard exists so this fails
loudly at the right line instead of computing a contrast ratio from garbage.

- [ ] **Step 1: Write the failing test**

Add to `app/src/theme/theme.test.ts`, and add the helper directly above the
`describe` block:

```ts
// WCAG 2.x relative luminance and contrast ratio, computed from the resolved
// token values so the assertion survives a ramp retune.
const luminance = (hex: string) => {
  const m = hex.replace('#', '').match(/.{2}/g)
  if (!m) throw new Error(`not a hex colour: ${hex}`)
  const [r, g, b] = m.map((h) => {
    const c = parseInt(h, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
```

and inside the `describe` block:

```ts
  it('keeps light muted legible on every tonal surface it can sit on', () => {
    // gray.500 measured 3.81:1 on surfaceContainer.high and 3.27:1 on .highest.
    // Inert until something rendered on the tonal levels — which the visual
    // direction now does everywhere.
    const muted = system.token('colors.gray.600') as string
    expect(muted).toMatch(/^#/)
    for (const step of ['white', 'gray.50', 'gray.100', 'gray.200', 'gray.300']) {
      const surface = system.token(`colors.${step}`) as string
      expect(contrast(muted, surface)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('pins light muted to the ramp step that clears the floor', () => {
    const token = system.tokens.getByName('colors.muted')
    expect(conditionsOf(token)).toEqual({
      _light: '{colors.gray.600}',
      _dark: '{colors.gray.400}',
    })
  })

  it('retires the card shadow and keeps the floating ones', () => {
    // Cards read as depth through tonal surface plus a hairline. A shadow role
    // with no consumer is how the numeric ones survived P2.
    expect(system.tokens.getByName('shadows.card')).toBeUndefined()
    for (const role of ['popover', 'dialog', 'drawer']) {
      expect(system.css({ boxShadow: role })).toEqual({ boxShadow: `var(--chakra-shadows-${role})` })
    }
  })
```

Then delete the existing `it('resolves role-named shadows', ...)` block, which
asserts `card` still exists and would now fail for the right reason but in the
wrong place.

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: FAIL on the `muted` conditions assertion (still `gray.500`) and on
`shadows.card` still being defined.

- [ ] **Step 3: Raise the contrast floor**

In `app/src/theme/semantic.ts`, replace line 30:

```ts
    // gray.500 clears AA on bg but not on the tonal levels (3.81:1 on
    // surfaceContainer.high, 3.27:1 on .highest), and app/ is read outdoors.
    muted: { value: { _light: "{colors.gray.600}", _dark: "{colors.gray.400}" } },
```

- [ ] **Step 4: Retire the card shadow**

In `app/src/theme/semantic.ts`, delete the whole `card: { ... }` entry from the
`shadows` object (lines 103-108) and update the block's leading comment to say
shadows are reserved for genuinely floating surfaces, cards use tonal elevation.

- [ ] **Step 5: Sync and confirm the theme tests pass**

```bash
cp app/src/theme/semantic.ts admin/src/theme/semantic.ts
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
cd app && npm test -- src/theme/theme.test.ts
```

Expected: PASS.

- [ ] **Step 6: Retarget the numeric shadows in `app/src/theme/recipes.ts`**

Four edits, each replacing a numeric shadow with the role that describes the
surface:

- `:36` — `select` → `content` → `boxShadow: "popover"`
- `:70` — `dialog` → `content` → `boxShadow: "dialog"` (currently `"2xl"`)
- `:122` — `tooltip` → `content` → `boxShadow: "popover"`
- `:145` — `popover` → `content` → `boxShadow: "popover"`

Also add `boxShadow: "drawer"` to the `drawer` → `content` slot (currently at
`:19-22`, which sets only `bg` and `color`).

- [ ] **Step 7: Retarget the same shadows in `admin/src/theme/recipes.ts`**

`admin`'s copy has no `toast` recipe, so its line numbers differ after that
point. Apply by slot, not by line: `select.content` → `popover`,
`dialog.content` → `dialog`, `tooltip.content` → `popover`,
`popover.content` → `popover`, and add `drawer.content` → `drawer`.

Do **not** `cp` between the two `recipes.ts` files — they are deliberately not
identical and are not CI-guarded.

- [ ] **Step 8: Run everything**

```bash
cd app && npm test && npm run build
cd ../admin && npm test && npm run build
diff app/src/theme/semantic.ts admin/src/theme/semantic.ts
```

Expected: all PASS, both builds succeed, `diff` silent.

- [ ] **Step 9: Commit**

```bash
git add app admin
git commit -m "fix(app,admin): raise muted contrast and give the shadow roles consumers"
```

---

### Task 5: One focus treatment everywhere

**Files:**
- Modify: `app/src/theme/index.ts` (`globalCss`), `admin/src/theme/index.ts`
- Test: `app/src/theme/theme.test.ts` → `cp` to admin

**Interfaces:**
- Consumes: the `primary` colour role.
- Produces: a global `:focus-visible` ring. P3, P4 and P5 must not override it
  per-component.

**Context for the implementer.** `:focus-visible`, never `:focus` — a mouse
click must not leave a ring, which is the single most common way this detail
goes wrong. The ring is the one place green appears outside the three uses the
spec allows, because it is state rather than decoration. `globalCss` is edited
in each app separately: `index.ts` is not one of the byte-identical files, so
make the same edit twice rather than copying (the two files differ elsewhere).

- [ ] **Step 1: Write the failing test**

Add to `app/src/theme/theme.test.ts`:

```ts
  it('rings focus-visible only, never plain focus', () => {
    // A mouse click leaving a ring is the usual way this goes wrong, so the
    // absence of a bare :focus rule is asserted, not just the presence of the
    // :focus-visible one.
    type Css = Record<string, unknown>
    const base = (system.getGlobalCss() as Css)['@layer base'] as Css
    const ring = base['&*:focus-visible'] as Record<string, string>
    expect(ring).toBeDefined()
    expect(ring.outlineWidth).toBe('2px')
    expect(ring.outlineStyle).toBe('solid')
    expect(ring.outlineColor).toBe('colors.primary')
    expect(ring.outlineOffset).toBe('2px')
    expect(Object.keys(base).some((k) => k.includes(':focus') && !k.includes(':focus-visible'))).toBe(false)
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: FAIL — `base['&*:focus-visible']` is `undefined`.

- [ ] **Step 3: Add the rule to both apps**

In `app/src/theme/index.ts` and `admin/src/theme/index.ts`, add to `globalCss`
after the `"*"` block:

```ts
    // Green appears here despite being reserved elsewhere: a focus ring is
    // state, not decoration. focus-visible only — a mouse click must not ring.
    "*:focus-visible": {
      outlineWidth: "2px",
      outlineStyle: "solid",
      outlineColor: "colors.primary",
      outlineOffset: "2px",
    },
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npm test -- src/theme/theme.test.ts`
Expected: PASS.

- [ ] **Step 5: Sync the test and run both suites**

```bash
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
cd app && npm test && npm run build
cd ../admin && npm test && npm run build
```

- [ ] **Step 6: Commit**

```bash
git add app admin
git commit -m "feat(app,admin): give both apps one focus-visible treatment"
```

---

### Task 6: Consolidate `app/` onto Lucide

**Files:**
- Modify: `app/src/components/common/ScrollToTopButton.tsx:3`
- Modify: `app/src/components/layout/Header.tsx:2`
- Modify: `app/src/components/ui/toggle-tip.tsx:8`
- Modify: `app/src/constants/navigation.ts:1-2`
- Modify: `app/src/features/auth/components/SignIn.tsx:11`
- Modify: `app/src/features/auth/components/ProfilePage.tsx:14-22`
- Modify: `app/src/features/calculator/components/GeneratePDFDialog.tsx:13-14`
- Modify: `app/src/features/cultivars/components/CultivarList.tsx:3`
- Modify: `app/src/features/feedback/components/FeedbackDialog.tsx:11-12`

**Interfaces:**
- Consumes: nothing.
- Produces: `app/src` importing from `react-icons/lu` exclusively. Task 8's CI
  guard depends on both this task and Task 7 being done.

**Context for the implementer.** `app/` and `admin/` between them import from
six icon families: Lucide (26), Material (19), Feather (4), Font Awesome 6 (4),
Font Awesome 5 (3), Heroicons (1). Lucide's 2px open stroke sits next to
Material's solid fill in the same view. Lucide wins because it is already the
majority and its stroke weight matches the quiet direction.

**Rename only — do not change any JSX, size prop, or layout.** If a component
renders `<FaArrowUp />`, it renders `<LuArrowUp />` afterwards and nothing else
moves.

**`ProfilePage.tsx` is migrated even though P4 deletes it.** That is deliberate:
seven wasted renames cost five minutes, whereas an exception in the CI guard
would outlive the file and quietly permit real drift.

**If a `Lu*` name below does not exist,** `tsc` fails the build with "has no
exported member". `react-icons` 5.5.0 tracks a Lucide version that renamed
several icons (`AlertCircle` → `CircleAlert`, `UserCircle` → `CircleUser`).
Check the actual export list rather than inventing a name, and record any
substitution you had to make in the commit body.

- [ ] **Step 1: Apply the renames**

| Current | Replacement |
|---|---|
| `FaArrowUp` | `LuArrowUp` |
| `FaGlobe` | `LuGlobe` |
| `FaCheck` | `LuCheck` |
| `HiOutlineInformationCircle` | `LuInfo` |
| `FiUser` | `LuUser` |
| `MdOutlineGrass` | `LuSprout` |
| `MdOutlineAdminPanelSettings` | `LuShieldCheck` |
| `MdOutlineListAlt` | `LuList` |
| `FaRegFilePdf` | `LuFileText` |
| `FaIdCard` | `LuIdCard` |
| `FaHeadset` | `LuHeadset` |
| `FaCommentDots` | `LuMessageCircle` |
| `FiLogOut` | `LuLogOut` |
| `FiShield` | `LuShield` |
| `FiFileText` | `LuFileText` |
| `FiChevronRight` | `LuChevronRight` |
| `FiCopy` | `LuCopy` |
| `FiCheck` | `LuCheck` |
| `FiAward` | `LuAward` |

Lucide has no PDF-specific glyph, which is why both `FaRegFilePdf` and
`FiFileText` land on `LuFileText`. In `GeneratePDFDialog.tsx` that is the only
file icon in the component, so there is no collision to resolve.

Every import specifier becomes `from "react-icons/lu"`. Where a file ends up
with two `react-icons/lu` import statements, merge them into one.

- [ ] **Step 2: Verify no non-Lucide import survives**

Run: `grep -rn "react-icons/\(md\|fi\|fa6\|fa\|hi\)" app/src`
Expected: no output.

- [ ] **Step 3: Run the suite and the build**

Run: `cd app && npm test && npm run build`
Expected: PASS. A failure naming a missing export means a renamed Lucide icon —
see the context note above.

- [ ] **Step 4: Commit**

```bash
git add app
git commit -m "refactor(app): consolidate five icon families onto Lucide"
```

---

### Task 7: Consolidate `admin/` onto Lucide

**Files:**
- Modify: `admin/src/components/common/ErrorState.tsx:2`
- Modify: `admin/src/components/common/WorkInProgress.tsx:2`
- Modify: `admin/src/components/layout/Header.tsx:3,5`
- Modify: `admin/src/components/layout/Sidebar.tsx:4-7`
- Modify: `admin/src/constants/navigation.ts:1-2`
- Modify: `admin/src/features/auth/components/ProfilePage.tsx:17-18`
- Modify: `admin/src/features/auth/components/SignIn.tsx:12`
- Modify: `admin/src/features/auth/components/SignUp.tsx:12`
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/DetailsView.tsx:2`
- Modify: `admin/src/features/cultivars/components/CultivarDetailsDrawer/index.tsx:13`
- Modify: `admin/src/features/cultivars/components/CultivarsTable.tsx:16`
- Modify: `admin/src/features/partners/components/BrandsGrid.tsx:17`
- Modify: `admin/src/features/partners/components/PartnersGrid.tsx:16`
- Modify: `admin/src/features/standards/components/StandardsPage.tsx:4`
- Modify: `admin/src/features/standards/components/StandardsSection.tsx:4`
- Modify: `admin/src/features/users/components/UsersTable.tsx:12`

**Interfaces:**
- Consumes: nothing. Independent of Task 6 — they touch disjoint files and can
  run in either order or in parallel.
- Produces: `admin/src` importing from `react-icons/lu` exclusively.

**Context for the implementer.** Same rules as Task 6: rename only, no JSX or
layout changes, merge duplicate `react-icons/lu` import statements, and if a
`Lu*` name does not exist check the real export list rather than inventing one.
`admin/` has test files that assert on rendered output — `PartnersGrid.test.tsx`
and `BrandsGrid.test.tsx` — so the suite is the real check here, not just `tsc`.

- [ ] **Step 1: Apply the renames**

| Current | Replacement |
|---|---|
| `MdOutlineErrorOutline` | `LuCircleAlert` |
| `MdErrorOutline` | `LuCircleAlert` |
| `MdOutlineConstruction` | `LuConstruction` |
| `FaGlobe` | `LuGlobe` |
| `FaCheck` | `LuCheck` |
| `MdOutlineAccountCircle` | `LuCircleUser` |
| `MdLogout` | `LuLogOut` |
| `MdChevronLeft` | `LuChevronLeft` |
| `MdChevronRight` | `LuChevronRight` |
| `FiUsers` | `LuUsers` |
| `MdOutlineGrass` | `LuSprout` |
| `MdLockOutline` | `LuLock` |
| `MdLock` | `LuLock` |
| `MdCheckCircleOutline` | `LuCircleCheck` |
| `FiTrash2` | `LuTrash2` |
| `FiLogOut` | `LuLogOut` |
| `FiShield` | `LuShield` |
| `FiFileText` | `LuFileText` |
| `FiChevronRight` | `LuChevronRight` |
| `MdOutlineAdminPanelSettings` | `LuShieldCheck` |
| `MdMailOutline` | `LuMail` |
| `MdOutlineListAlt` | `LuList` |
| `MdClose` | `LuX` |
| `MdAdd` | `LuPlus` |
| `MdOutlinePeopleAlt` | `LuUsers` |

Note `MdLockOutline` and `MdLock` both land on `LuLock`, and `MdErrorOutline`
and `MdOutlineErrorOutline` both land on `LuCircleAlert`. They appear in
different files, so no single import statement gains a duplicate — but
`ProfilePage.tsx:17-18` imports from both `md` and `fi` and must end up with one
merged `react-icons/lu` statement.

- [ ] **Step 2: Verify no non-Lucide import survives**

Run: `grep -rn "react-icons/\(md\|fi\|fa6\|fa\|hi\)" admin/src`
Expected: no output.

- [ ] **Step 3: Run the suite and the build**

Run: `cd admin && npm test && npm run build`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add admin
git commit -m "refactor(admin): consolidate four icon families onto Lucide"
```

---

### Task 8: CI guards for the icon family and the shared test

**Files:**
- Modify: `.github/workflows/design-tokens-ci.yml`

**Interfaces:**
- Consumes: Tasks 6 and 7 must both be merged first, or the new job fails on
  arrival.
- Produces: nothing consumed by later phases.

**Context for the implementer.** Two guards land together because both are one
step in the same workflow. The icon guard is what stops the six-family drift
from reappearing during P3–P6, which is when the most new components get
written. P2's outcome also recorded that `theme.test.ts` is kept byte-identical
by convention with nothing enforcing it — same fix, same file.

The workflow's `paths:` filters currently only fire on `src/theme/**` changes,
so the icon guard would never run on a component-only commit. The filters have
to widen for the guard to be worth adding at all — that is the part most likely
to be skipped.

- [ ] **Step 1: Widen the path filters**

In `.github/workflows/design-tokens-ci.yml`, add to **both** the `push.paths`
and `pull_request.paths` lists:

```yaml
      - "app/src/**"
      - "admin/src/**"
```

- [ ] **Step 2: Add the shared-test drift step**

After the existing "Motion springs are identical" step:

```yaml
      - name: Theme tests are identical
        if: always()
        run: diff app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
```

- [ ] **Step 3: Add the icon-family guard as a second job**

```yaml
  icons:
    name: Single icon family
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      # Six families shipped side by side before P2.5 — Lucide's 2px open
      # stroke next to Material's solid fill in one view. Mixed stroke weight
      # is the kind of drift nobody reports and everybody feels.
      - name: Only react-icons/lu is imported
        run: |
          if grep -rnE 'react-icons/(md|fi|fa6|fa|hi|io|io5|bs|bi|ai|gi|ri|si|ti|vsc|wi|cg|tb|pi|lia|lib|sl)' app/src admin/src; then
            echo "::error::Import icons from react-icons/lu only — see docs/superpowers/specs/2026-08-03-visual-direction-design.md section 5.1"
            exit 1
          fi
```

- [ ] **Step 4: Verify the guard fails on a real violation**

```bash
git checkout -b tmp-guard-check
printf '\nimport { MdAdd } from "react-icons/md";\n' >> app/src/constants/navigation.ts
grep -rnE 'react-icons/(md|fi|fa6|fa|hi)' app/src admin/src
```

Expected: the `grep` prints the line just added and exits 0, which is what makes
the workflow step exit 1. Then undo:

```bash
git checkout app/src/constants/navigation.ts
git checkout development && git branch -D tmp-guard-check
```

- [ ] **Step 5: Verify the clean tree passes**

Run: `grep -rnE 'react-icons/(md|fi|fa6|fa|hi)' app/src admin/src; echo "exit=$?"`
Expected: no output, `exit=1` — grep found nothing, so the workflow step passes.

- [ ] **Step 6: Commit**

```bash
git add .github/workflows/design-tokens-ci.yml
git commit -m "ci: guard the single icon family and the shared theme test"
```

---

## Out of scope for this plan

Named explicitly so nobody folds them in:

- **Migrating the 126 `borderRadius` call sites** onto `control`/`surface`. P5.
- **Applying the seven type roles to any screen.** P3 for the shell, P5 for the rest.
- **Skeletons, the answer moment, empty/error states, microcopy, the launch
  surface** — spec §5.2–5.6, all P5, except the launch surface which can run
  independently at any point.
- **Installing `motion` and wiring `MotionConfig`.** P3 owns it, per P2's outcome.
- **Aligning Chakra 3.31.0 (`app`) with 3.33.0 (`admin`).** Still deferred, and
  worth doing before P5 rather than during it.
- **The removals in spec §4.1.** They are component edits — P5.

Two spec sections deliberately produce **no** task here, which is not an
oversight:

- **§3.3 spacing** keeps Chakra's scale and only restricts which steps
  components may use. The layout tokens it names (`gutter`, `stack`, `section`)
  already exist from P2. It is a review rule, not a token change.
- **§3.5 density** and **§3.7's** green-usage rule both bite at the recipe and
  component level, so they land with the components in P3 and P5.

## Verification before calling this done

```bash
cd app && npm run lint && npm test && npm run build
cd ../admin && npm run lint && npm test && npm run build
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts
diff app/src/theme/semantic.ts admin/src/theme/semantic.ts
diff app/src/theme/springs.ts admin/src/theme/springs.ts
diff app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
grep -rnE 'react-icons/(md|fi|fa6|fa|hi)' app/src admin/src
```

All six commands pass, all four `diff`s silent, the `grep` finds nothing.
