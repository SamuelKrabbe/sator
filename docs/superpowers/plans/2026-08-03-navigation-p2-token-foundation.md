# P2 — Token Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace each app's single `src/theme.ts` with a layered `src/theme/` module — primitives, semantic roles, M3 motion springs, per-app recipes — three layers of which are byte-identical across `app/` and `admin/` and guarded in CI.

**Architecture:** `theme/tokens.ts` (primitives: colour ramps, breakpoints, icon sizes, layout spacing, safe-area insets, M3 type scale, CSS durations/easings), `theme/semantic.ts` (M3 colour-role subset + role-named shadows), `theme/springs.ts` (M3 Expressive + Standard spring physics as typed data), `theme/recipes.ts` (per-app slot recipes, deliberately unguarded), `theme/index.ts` (assembly + `globalCss` + `system` export). The first three are created once and `cp`-ed to the other app so byte-identity is structural, not clerical. Tokens are *added*; no existing call site is migrated in P2.

**Tech Stack:** TypeScript 5.9, Chakra UI v3 (`app` 3.31.0, `admin` 3.33.0), Vitest 4, GitHub Actions.

## Global Constraints

- `app/` and `admin/` are independent. **No shared package, no cross-app imports.** The duplication is deliberate and CI-enforced.
- `theme/tokens.ts`, `theme/semantic.ts`, `theme/springs.ts` must be **byte-identical** between the two apps. Always author in `app/`, then `cp app/src/theme/<file> admin/src/theme/<file>`. Never hand-retype.
- `theme/recipes.ts` is **not** guarded and is expected to diverge.
- Feature modules are imported through their barrel `index.ts` only.
- P2 adds **no user-facing strings**, so no `src/i18n/translations/{pt,en,es}.ts` keys are touched in either app. If you find yourself adding one, you have left the plan's scope — stop and report.
- P2 is **not breaking**: no API route, no `DB_VERSION`, no public contract changes. **Do not run `./bump-version.sh`.**
- No new npm dependency. The `motion` package is P3's, not P2's.
- Verification per app: `cd <app|admin> && npm test && npx tsc -b --noEmit && npm run lint && npm run build`.
- `admin` lint carries **5 pre-existing errors** in the Chakra CLI-generated `src/components/ui/{color-mode,toaster}.tsx`. Do not fix them. Do confirm the count has not grown — record the number you observe.
- Never merge to `main`. Never push. Commit only on `development`.
- Comments explain **why**, never what. Short, and only where the reason is non-obvious.

---

## File Structure

| File | Guarded | Responsibility |
|---|---|---|
| `<app>/src/theme/tokens.ts` | yes | Primitive scales: colour ramps, breakpoints, icon sizes, layout + safe-area spacing, M3 type scale, CSS durations/easings |
| `<app>/src/theme/semantic.ts` | yes | M3 colour-role subset (`on*`, `*Container`, `surfaceContainer.*`, `outline`), role-named shadows |
| `<app>/src/theme/springs.ts` | yes | M3 Expressive + Standard spring physics, with derived damping coefficient |
| `<app>/src/theme/springs.test.ts` | no (identical anyway) | Pins the ζ/k → c conversion against literal expected values |
| `<app>/src/theme/recipes.ts` | **no** | Per-app slot recipes, moved verbatim from `theme.ts` |
| `<app>/src/theme/index.ts` | no | `globalCss` (incl. reduced-motion), assembly, `export const system` |
| `<app>/src/theme/theme.test.ts` | no | Asserts the assembled system resolves tokens and roles |
| `.github/workflows/design-tokens-ci.yml` | — | Three `diff` steps, one per guarded layer |
| `<app>/src/theme.ts` | — | **deleted** |
| `<app>/src/components/ui/provider.tsx` | — | import path `@/theme.ts` → `@/theme` |

---

## Decisions this plan locks (recorded because the kickoff brief asked for them explicitly)

**1. P1's `src/constants/layout.ts` stays a plain constants module. Nav and header heights do NOT become tokens.**
Two independent reasons. First, byte-identity: `app` exports four constants (`MOBILE_NAV_HEIGHT`, `MOBILE_NAV_TOTAL_HEIGHT`, `HEADER_HEIGHT`, `HEADER_TOTAL_HEIGHT_MD`), `admin` exports two. Putting them in the guarded `tokens.ts` would force `admin` to ship two dead header tokens purely to satisfy `diff`. Second, mechanics: these values are consumed inside `calc()` **template literals in TypeScript** (`` `calc(${MOBILE_NAV_HEIGHT} + env(...))` ``). A Chakra token is a CSS custom property resolved at style time and cannot be interpolated into a TS string. Promoting them would mean keeping the constants anyway and having two sources — exactly the drift P1 just eliminated.
What *does* move into tokens is the **safe-area inset family** (`spacing.safeTop/safeBottom/safeLeft/safeRight`), because both apps need it, it is a pure CSS value, and P3's shell consumes it as a prop.

**2. Light-mode `primary` changes from `pasture.600` to `pasture.700`. This is a WCAG AA fix, not a restyle.**
Measured: `pasture.600` (`#2F934F`) against white is **3.88:1** — below the 4.5:1 floor for normal text. P1 standardised `color="primary"` for nav active state, so the failure is live in both apps today. `pasture.700` (`#236C38`) is **6.41:1** against white, and because contrast is symmetric, the same swap also makes white-on-primary button fills pass. Every other role was measured too; the table in Task 3 carries the ratios. This is the one deliberate visual change in P2 — the green gets one step darker in light mode. Dark mode is unchanged (`pasture.400`, 7.66:1 on `gray.900`).

**3. `warning` is a fill role, not a text role.**
`warning.600` on white is **2.57:1** and no shade of this ramp clears 4.5:1 on white while still reading as yellow. So `warning` ships as a surface colour with `onWarning: black` (10.67:1 on the shipped `warning.500`), and text that must be warning-coloured uses `onWarningContainer` on a `warningContainer` background (7.6:1). This is precisely what the M3 container roles exist for. The plan does not soften this into a lint rule; it is documented in a comment at the token.

**Two values were overridden mid-phase and this document has been corrected to match what shipped.** Both were WCAG AA failures found while Task 3 was under review, not restyles:
- Dark `outline` shipped as `gray.400`, not `gray.500`. The original value was measured against `gray.900` only; on the elevated tonal surfaces it also sits on it fell under the 3:1 floor.
- The light `warning` chain shipped one step lighter throughout — DEFAULT `warning.500`, hover `.600`, active `.700`, not `.600`/`.700`/`.800`. Black on the old active step (`warning.800`) is 3.80:1 and fails 4.5:1, so the whole chain moved rather than only the pressed state. The visible effect is a brighter yellow in light mode.

Later phases should read the ratio table and the `semantic.ts` block below as the shipped values.

---

## Drift reconciliation (the "four existing drifts" from the spec)

| # | Drift | Ruling |
|---|---|---|
| 1 | `app` `theme.ts` has a `#root` rule with `env(safe-area-inset-left/right)`; `admin` has none | **Both get it.** It is a landscape-notch guard and is inert where there is no notch. |
| 2 | `admin` declares a `warning` colour ramp; `app` does not | **Both get it** (guarded file, and P2 introduces `warning` semantic roles that need it). |
| 3 | `admin` semantic `bg` and `border` use the nested `{ DEFAULT: { value } }` shape; `app` uses flat `{ value }` | **Both use nested.** `admin` was not the drifted file. Verified empirically: a nested `DEFAULT` still resolves `color="primary"` and `borderColor="border"` unchanged, so no P1 call site needs editing. |
| 4 | `dialog` recipe `content.maxH` at `sm`: `app` `76vh`, `admin` `90vh` | **Both become `76vh`.** `admin`'s value is the bug: the positioner adds `pt: 20vh` at `sm`, so `20 + 90 = 110vh` pushes a tall dialog's footer off screen. `app`'s comment already carries the arithmetic. |

`admin`'s `globalCss` `[data-part='badge']` rule stays `admin`-only — it was a targeted fix and `globalCss` lives in the unguarded `index.ts`.

---

### Task 1: Motion springs

**Files:**
- Create: `app/src/theme/springs.ts`
- Create: `app/src/theme/springs.test.ts`
- Create: `admin/src/theme/springs.ts` (via `cp`)
- Create: `admin/src/theme/springs.test.ts` (via `cp`)

**Interfaces:**
- Consumes: nothing.
- Produces: `export interface Spring { dampingRatio: number; stiffness: number; mass: number; damping: number }`, `export interface SpringSpeeds { default: Spring; fast: Spring; slow: Spring }`, `export interface SpringScheme { spatial: SpringSpeeds; effects: SpringSpeeds }`, `export const springs: { expressive: SpringScheme; standard: SpringScheme }`, `export const defaultSprings: SpringScheme`. Task 5 imports nothing from here (P3 does), so this task is self-contained.

**Context for the implementer**

These are not invented numbers. They are the exact values from `androidx.compose.material3`'s `ExpressiveMotionTokens.kt` and `StandardMotionTokens.kt`. M3 expresses spring bounciness as a **damping ratio** ζ (dimensionless), but the JS animation library P3 will install consumes an **absolute damping coefficient** `c`. The conversion is `c = 2ζ√(k·m)` with `m = 1`.

The spec named this conversion as the single place a transposed digit ships a visibly wrong spring. The mitigation has two halves, and you must implement **both**:

1. `springs.ts` **computes** `damping` from `dampingRatio` and `stiffness` via a helper. Do not hand-type the coefficients into the data — that reintroduces exactly the transcription risk this is guarding against.
2. `springs.test.ts` asserts against **hardcoded literal expected numbers**. This is what makes the test real: because the implementation computes and the test hardcodes, a wrong *formula* (a dropped factor of 2, `k` instead of `√k`) produces different numbers and the test fails. A test that recomputed with the same helper would pass for any formula and would be worthless. **A wrong implementation looks like:** `damping: 2 * dampingRatio * stiffness` — which yields `608` for the expressive spatial default instead of `31.189741903388683`.

Spatial springs (position, size, shape, rotation) are allowed to overshoot. Effects springs (colour, opacity) must never bounce: ζ is exactly `1.0` and the effects triple is byte-identical between the two schemes. Do not "simplify" by sharing one object reference between the schemes — keep them written out, because P3 may tune one scheme without the other.

- [ ] **Step 1: Write the failing test**

Create `app/src/theme/springs.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { springs, defaultSprings, type Spring } from './springs'

// M3 publishes damping *ratio*; the animation library consumes an absolute
// damping coefficient. These literals are the independently computed
// c = 2ζ√(k·m), m = 1 — hardcoded on purpose so a wrong formula in springs.ts
// produces a different number and fails here.
const EXPECTED: Record<string, { dampingRatio: number; stiffness: number; damping: number }> = {
  'expressive.spatial.default': { dampingRatio: 0.8, stiffness: 380, damping: 31.189741903388683 },
  'expressive.spatial.fast': { dampingRatio: 0.6, stiffness: 800, damping: 33.94112549695428 },
  'expressive.spatial.slow': { dampingRatio: 0.8, stiffness: 200, damping: 22.627416997969522 },
  'expressive.effects.default': { dampingRatio: 1.0, stiffness: 1600, damping: 80 },
  'expressive.effects.fast': { dampingRatio: 1.0, stiffness: 3800, damping: 123.28828005937953 },
  'expressive.effects.slow': { dampingRatio: 1.0, stiffness: 800, damping: 56.568542494923804 },
  'standard.spatial.default': { dampingRatio: 0.9, stiffness: 700, damping: 47.62352359916263 },
  'standard.spatial.fast': { dampingRatio: 0.9, stiffness: 1400, damping: 67.34983296193096 },
  'standard.spatial.slow': { dampingRatio: 0.9, stiffness: 300, damping: 31.176914536239796 },
  'standard.effects.default': { dampingRatio: 1.0, stiffness: 1600, damping: 80 },
  'standard.effects.fast': { dampingRatio: 1.0, stiffness: 3800, damping: 123.28828005937953 },
  'standard.effects.slow': { dampingRatio: 1.0, stiffness: 800, damping: 56.568542494923804 },
}

const at = (path: string): Spring => {
  const [scheme, group, speed] = path.split('.') as [
    keyof typeof springs,
    'spatial' | 'effects',
    'default' | 'fast' | 'slow',
  ]
  return springs[scheme][group][speed]
}

describe('springs', () => {
  it.each(Object.keys(EXPECTED))('%s matches the M3 source values', (path) => {
    const spring = at(path)
    const expected = EXPECTED[path]
    expect(spring.dampingRatio).toBe(expected.dampingRatio)
    expect(spring.stiffness).toBe(expected.stiffness)
    expect(spring.mass).toBe(1)
    expect(spring.damping).toBeCloseTo(expected.damping, 10)
  })

  it('never lets an effects spring overshoot', () => {
    for (const scheme of ['expressive', 'standard'] as const) {
      for (const speed of ['default', 'fast', 'slow'] as const) {
        expect(springs[scheme].effects[speed].dampingRatio).toBe(1)
      }
    }
  })

  it('shares the effects triple between the two schemes', () => {
    for (const speed of ['default', 'fast', 'slow'] as const) {
      expect(springs.expressive.effects[speed]).toEqual(springs.standard.effects[speed])
    }
  })

  it('defaults to the expressive scheme', () => {
    expect(defaultSprings).toBe(springs.expressive)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run src/theme/springs.test.ts`
Expected: FAIL — `Failed to resolve import "./springs"`.

- [ ] **Step 3: Write the implementation**

Create `app/src/theme/springs.ts`:

```ts
// M3 motion, exact values from androidx.compose.material3
// ExpressiveMotionTokens.kt / StandardMotionTokens.kt. Expressive is the
// default; Standard is available for utilitarian surfaces.
//
// The *values* ship here as typed data with no dependency. The animation
// library that consumes them arrives in P3, alongside the first animated
// surface to verify it against.

export interface Spring {
  dampingRatio: number
  stiffness: number
  mass: number
  /** c = 2ζ√(k·m) — what an animation library takes, derived from M3's ratio. */
  damping: number
}

export interface SpringSpeeds {
  default: Spring
  fast: Spring
  slow: Spring
}

export interface SpringScheme {
  /** Position, size, shape, rotation. Allowed to overshoot. */
  spatial: SpringSpeeds
  /** Colour and opacity. Never overshoots — ζ is exactly 1. */
  effects: SpringSpeeds
}

const MASS = 1

const spring = (dampingRatio: number, stiffness: number): Spring => ({
  dampingRatio,
  stiffness,
  mass: MASS,
  damping: 2 * dampingRatio * Math.sqrt(stiffness * MASS),
})

const effects = (): SpringSpeeds => ({
  default: spring(1.0, 1600),
  fast: spring(1.0, 3800),
  slow: spring(1.0, 800),
})

export const springs: { expressive: SpringScheme; standard: SpringScheme } = {
  expressive: {
    spatial: {
      default: spring(0.8, 380),
      fast: spring(0.6, 800),
      slow: spring(0.8, 200),
    },
    effects: effects(),
  },
  standard: {
    spatial: {
      default: spring(0.9, 700),
      fast: spring(0.9, 1400),
      slow: spring(0.9, 300),
    },
    effects: effects(),
  },
}

export const defaultSprings: SpringScheme = springs.expressive
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd app && npx vitest run src/theme/springs.test.ts`
Expected: PASS, 15 tests (12 parameterised + 3).

If `defaultSprings` fails the `toBe` identity check, you assigned a copy instead of the same reference — assign `springs.expressive` directly.

- [ ] **Step 5: Copy both files to `admin`**

```bash
cd /home/samuel/code/sator
mkdir -p admin/src/theme
cp app/src/theme/springs.ts admin/src/theme/springs.ts
cp app/src/theme/springs.test.ts admin/src/theme/springs.test.ts
diff app/src/theme/springs.ts admin/src/theme/springs.ts && echo "springs.ts identical"
```

Expected: `springs.ts identical`, no diff output.

- [ ] **Step 6: Run the test in `admin`**

Run: `cd admin && npx vitest run src/theme/springs.test.ts`
Expected: PASS, 15 tests.

- [ ] **Step 7: Commit**

```bash
cd /home/samuel/code/sator
git add app/src/theme/springs.ts app/src/theme/springs.test.ts admin/src/theme/springs.ts admin/src/theme/springs.test.ts
git commit -m "feat(app,admin): add M3 expressive and standard motion springs"
```

---

### Task 2: Primitive tokens

**Files:**
- Create: `app/src/theme/tokens.ts`
- Create: `admin/src/theme/tokens.ts` (via `cp`)

**Interfaces:**
- Consumes: nothing.
- Produces: `export const breakpoints`, `export const tokens`, `export const textStyles`. All three are plain objects in Chakra `defineConfig` shape, consumed by `theme/index.ts` in Task 5 as `theme: { breakpoints, tokens, textStyles, ... }`. `tokens` contains the keys `colors`, `spacing`, `sizes`, `durations`, `easings`.

**Context for the implementer**

Chakra's own scale values (spacing steps, radii, numeric sizes, `fontSizes`, `zIndex`) are **not redeclared**. They come from `defaultConfig`, which `index.ts` already merges. This was verified: M3's grid is 4dp with 8dp rhythm, which is exactly Chakra's scale, so keeping the default *is* the M3-correct choice. What this file adds on top is: the brand colour ramps, a named breakpoint set (values equal to Chakra's defaults, declared so they are pointable-at rather than implicit), icon sizes, 8px-rhythm layout spacing, safe-area insets, the full M3 type scale, and CSS-side duration/easing tokens for transitions that should stay in CSS rather than becoming JS springs.

Two shape facts, both verified empirically against the installed Chakra, so do not "fix" them:

- A token value is `{ value: ... }`. A nested group is `{ child: { value: ... } }`. `textStyles` nest the same way, and `textStyle="body.large"` expands to all four CSS properties in one prop.
- `spacing` tokens accept a raw CSS function string. `spacing.safeBottom` with value `env(safe-area-inset-bottom)` resolves to that literal, so `pb="safeBottom"` works.

The type scale is M3's 15 styles. Sizes converted from sp to rem at 16px base; `letterSpacing` converted from M3's absolute sp tracking to `em` by dividing by the font size, which is what makes it scale correctly. Do not round these further.

- [ ] **Step 1: Write the file**

Create `app/src/theme/tokens.ts`:

```ts
// Primitive scales. Byte-identical with admin/src/theme/tokens.ts and guarded
// in CI — edit app's copy and cp it across, never hand-edit both.
//
// Chakra's own spacing, radii, fontSizes and zIndex scales are deliberately
// not redeclared: M3's 4dp grid with 8dp rhythm is already Chakra's scale, so
// inheriting defaultConfig is the M3-correct choice rather than a shortcut.

// Equal to Chakra's defaults. Declared so later phases can point at a named
// set instead of an implicit one.
export const breakpoints = {
  sm: "480px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
}

export const tokens = {
  colors: {
    pasture: {
      50: { value: "#E8F6EC" },
      100: { value: "#C6E8D0" },
      200: { value: "#A3DABB" },
      300: { value: "#80CC9F" },
      400: { value: "#5EBD83" },
      500: { value: "#3CAF68" },
      600: { value: "#2F934F" },
      700: { value: "#236C38" },
      800: { value: "#174421" },
      900: { value: "#0C1D0C" },
    },
    warning: {
      50: { value: "#FFFBEA" },
      100: { value: "#FFF3C4" },
      200: { value: "#FCE588" },
      300: { value: "#FADB5F" },
      400: { value: "#F7C948" },
      500: { value: "#F0B429" },
      600: { value: "#DE911D" },
      700: { value: "#CB6E17" },
      800: { value: "#B44D12" },
      900: { value: "#8D2B0B" },
    },
    danger: {
      50: { value: "#FEF2F2" },
      100: { value: "#FEE2E2" },
      200: { value: "#FECACA" },
      300: { value: "#FCA5A5" },
      400: { value: "#F87171" },
      500: { value: "#EF4444" },
      600: { value: "#DC2626" },
      700: { value: "#B91C1C" },
      800: { value: "#991B1B" },
      900: { value: "#7F1D1D" },
    },
  },

  spacing: {
    // A fixed or absolutely positioned element is unaffected by ancestor
    // padding, so anything pinned to a screen edge reserves its own inset.
    safeTop: { value: "env(safe-area-inset-top)" },
    safeBottom: { value: "env(safe-area-inset-bottom)" },
    safeLeft: { value: "env(safe-area-inset-left)" },
    safeRight: { value: "env(safe-area-inset-right)" },

    // 8px-rhythm layout steps for P3-P5 to build against.
    gutter: { value: "1rem" },
    stack: { value: "1.5rem" },
    section: { value: "2rem" },
  },

  sizes: {
    icon: {
      xs: { value: "1rem" },
      sm: { value: "1.25rem" },
      md: { value: "1.5rem" },
      lg: { value: "2rem" },
      xl: { value: "2.5rem" },
    },
    // WCAG 2.2 target-size floor, the value P1 applied by hand to three
    // controls. Named so P5 stops respelling it.
    touch: { value: "44px" },
  },

  // For hover, focus and colour transitions that should stay CSS. Anything
  // spatial uses the springs in ./springs.ts instead.
  durations: {
    quick: { value: "150ms" },
    standard: { value: "250ms" },
    expressive: { value: "400ms" },
  },

  easings: {
    m3Standard: { value: "cubic-bezier(0.2, 0, 0, 1)" },
    m3StandardAccelerate: { value: "cubic-bezier(0.3, 0, 1, 1)" },
    m3StandardDecelerate: { value: "cubic-bezier(0, 0, 0, 1)" },
    m3Emphasized: { value: "cubic-bezier(0.2, 0, 0, 1)" },
    m3EmphasizedAccelerate: { value: "cubic-bezier(0.3, 0, 0.8, 0.15)" },
    m3EmphasizedDecelerate: { value: "cubic-bezier(0.05, 0.7, 0.1, 1)" },
  },
}

// M3's 15-style type scale. sp converted to rem at a 16px base; M3's absolute
// sp tracking converted to em (tracking / fontSize) so it scales with the type.
export const textStyles = {
  display: {
    large: {
      value: { fontSize: "3.5625rem", lineHeight: "4rem", fontWeight: "400", letterSpacing: "-0.00439em" },
    },
    medium: {
      value: { fontSize: "2.8125rem", lineHeight: "3.25rem", fontWeight: "400", letterSpacing: "0em" },
    },
    small: {
      value: { fontSize: "2.25rem", lineHeight: "2.75rem", fontWeight: "400", letterSpacing: "0em" },
    },
  },
  headline: {
    large: {
      value: { fontSize: "2rem", lineHeight: "2.5rem", fontWeight: "400", letterSpacing: "0em" },
    },
    medium: {
      value: { fontSize: "1.75rem", lineHeight: "2.25rem", fontWeight: "400", letterSpacing: "0em" },
    },
    small: {
      value: { fontSize: "1.5rem", lineHeight: "2rem", fontWeight: "400", letterSpacing: "0em" },
    },
  },
  title: {
    large: {
      value: { fontSize: "1.375rem", lineHeight: "1.75rem", fontWeight: "400", letterSpacing: "0em" },
    },
    medium: {
      value: { fontSize: "1rem", lineHeight: "1.5rem", fontWeight: "500", letterSpacing: "0.009375em" },
    },
    small: {
      value: { fontSize: "0.875rem", lineHeight: "1.25rem", fontWeight: "500", letterSpacing: "0.00714em" },
    },
  },
  body: {
    large: {
      value: { fontSize: "1rem", lineHeight: "1.5rem", fontWeight: "400", letterSpacing: "0.03125em" },
    },
    medium: {
      value: { fontSize: "0.875rem", lineHeight: "1.25rem", fontWeight: "400", letterSpacing: "0.01786em" },
    },
    small: {
      value: { fontSize: "0.75rem", lineHeight: "1rem", fontWeight: "400", letterSpacing: "0.03333em" },
    },
  },
  label: {
    large: {
      value: { fontSize: "0.875rem", lineHeight: "1.25rem", fontWeight: "500", letterSpacing: "0.00714em" },
    },
    medium: {
      value: { fontSize: "0.75rem", lineHeight: "1rem", fontWeight: "500", letterSpacing: "0.04167em" },
    },
    small: {
      value: { fontSize: "0.6875rem", lineHeight: "1rem", fontWeight: "500", letterSpacing: "0.04545em" },
    },
  },
}
```

- [ ] **Step 2: Copy to `admin` and confirm identity**

```bash
cd /home/samuel/code/sator
cp app/src/theme/tokens.ts admin/src/theme/tokens.ts
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts && echo "tokens.ts identical"
```

Expected: `tokens.ts identical`.

- [ ] **Step 3: Typecheck both apps**

Run: `cd app && npx tsc -b --noEmit` then `cd ../admin && npx tsc -b --noEmit`
Expected: no output, exit 0 in both.

Nothing imports this file yet, so a failure here is a syntax or `noUnusedLocals` problem in the file itself.

- [ ] **Step 4: Commit**

```bash
cd /home/samuel/code/sator
git add app/src/theme/tokens.ts admin/src/theme/tokens.ts
git commit -m "feat(app,admin): add primitive design tokens and the M3 type scale"
```

---

### Task 3: Semantic colour roles

**Files:**
- Create: `app/src/theme/semantic.ts`
- Create: `admin/src/theme/semantic.ts` (via `cp`)

**Interfaces:**
- Consumes: colour ramp names from `tokens.ts` (`pasture`, `warning`, `danger`) by string reference `{colors.<ramp>.<step>}`; Chakra defaults `gray`, `blue`, `white`, `black`.
- Produces: `export const semanticTokens`, consumed by `theme/index.ts` in Task 5 as `theme: { semanticTokens, ... }`. Contains `colors` and `shadows`.

**Context for the implementer**

This is an **M3 working subset**, not the full role graph. It deliberately skips `tertiary` (no second brand colour exists to seed it), `inverseSurface`, `scrim`, and generated tonal palettes (a ramp generated from `#2F934F` is not guaranteed to match the shipped brand green).

Three things here are compositions, not selections:

**The nested-`DEFAULT` shape is load-bearing for backward compatibility.** `primary: { DEFAULT: {...}, hover: {...}, active: {...} }` still resolves `color="primary"` to the `DEFAULT` value — verified against the installed Chakra. That is what lets P1's `color="primary"` and `color="muted"` call sites survive untouched.

**The flat `primaryHover` / `dangerHover` aliases are required, and they collide with the nested tokens on purpose.** Two facts, both verified:
- Without the flat alias declared, `color="primaryHover"` does **not** fall back to `primary.hover`. It passes through as the raw string `"primaryHover"`, an invalid CSS colour, and the text silently renders inherited. So deleting the aliases breaks live call sites without failing a build. **Do not delete them** — P5 migrates the call sites, not P2.
- Chakra kebab-cases token paths into CSS variables, so flat `primaryHover` and nested `primary.hover` both emit `--chakra-colors-primary-hover`. They are the *same variable*. That is why the plan gives them the same ramp step: they cannot be allowed to disagree, because only one declaration would survive. Task 5's test pins this — if you change one value, change both or the test fails.

**The contrast values below are measured, not assumed.** Every `on*` pairing was computed. Do not substitute "nicer" shades:

| pairing | ratio | verdict |
|---|---|---|
| `primary` light `pasture.700` as text on white | 6.41 | AA ✓ (was 3.88 with `pasture.600` — the bug this fixes) |
| `onPrimary` white on `pasture.700` | 6.41 | AA ✓ |
| `primary` dark `pasture.400` on `gray.900` | 7.66 | AA ✓ |
| `onPrimary` dark `pasture.900` on `pasture.400` | 7.59 | AA ✓ |
| `onDanger` light white on `danger.600` | 4.83 | AA ✓ |
| `onDanger` dark `gray.900` on `danger.400` | 6.40 | AA ✓ (`danger.900` would be 3.62 ✗) |
| `onWarning` black on light `warning` chain `.500`/`.600`/`.700` | 10.67 / 7.74 / 5.48 | AA ✓ (`.800` would be 3.80 ✗ — why the whole chain moved a step lighter) |
| `onInfo` light white on `blue.600` | 5.17 | AA ✓ |
| `onInfo` dark `gray.900` on `blue.400` | 8.26 | AA ✓ |
| `onPrimaryContainer` light `pasture.900` on `pasture.100` | 13.25 | AA ✓ |
| `onWarningContainer` light `warning.900` on `warning.100` | 7.60 | AA ✓ |
| `outline` light `gray.500` on every light surface level (worst is `gray.300`) | 3.27 min | ≥3:1 non-text ✓ |
| `outline` dark `gray.400` on `gray.900`/`.800`/`.700`/`.600` | 6.91 / 5.81 / 4.07 / 3.02 | ≥3:1 non-text ✓ (`gray.500` failed on the elevated levels) |
| `outlineVariant` `gray.200` on white | 1.27 | decorative only, by design |
| `text` on every `surfaceContainer` level | 10.08–19.11 | AA ✓ |

**`outline` and `border` are different roles and both must exist.** `border` (`gray.200`/`gray.700`) is today's value and stays, so nothing visually shifts; it is for decorative dividers, which WCAG does not require to meet 3:1. `outline` (light `gray.500` / dark `gray.400`) is the new role for boundaries that carry meaning — input borders, unfilled button edges — where 3:1 *is* required. `outlineVariant` is an explicit alias of the decorative value so P5 has an M3-named handle for it.

- [ ] **Step 1: Write the file**

Create `app/src/theme/semantic.ts`:

```ts
// M3 colour roles, working subset. Byte-identical across app/ and admin/ and
// guarded in CI — edit one copy and cp it across, never hand-edit both.
//
// Skipped from the full M3 role graph: tertiary (no second brand colour to
// seed it), inverseSurface, scrim, and generated tonal palettes (a ramp
// generated from the pasture seed is not guaranteed to match the shipped
// brand green).
//
// Every on* pairing below was measured against WCAG 2.2 AA. The plan that
// introduced this file carries the full ratio table.

export const semanticTokens = {
  colors: {
    bg: {
      DEFAULT: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    },
    surface: { value: { _light: "{colors.white}", _dark: "{colors.gray.800}" } },

    // Tonal elevation. Carries structural depth without shadows, which barely
    // register in dark mode.
    surfaceContainer: {
      lowest: { value: { _light: "{colors.white}", _dark: "{colors.black}" } },
      low: { value: { _light: "{colors.gray.50}", _dark: "{colors.gray.900}" } },
      DEFAULT: { value: { _light: "{colors.gray.100}", _dark: "{colors.gray.800}" } },
      high: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
      highest: { value: { _light: "{colors.gray.300}", _dark: "{colors.gray.600}" } },
    },

    text: { value: { _light: "{colors.gray.800}", _dark: "{colors.gray.100}" } },
    muted: { value: { _light: "{colors.gray.500}", _dark: "{colors.gray.400}" } },

    // Decorative dividers. Not required to clear 3:1.
    border: {
      DEFAULT: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },
    },
    // Boundaries that carry meaning (input edges, unfilled controls) — these
    // do have to clear 3:1, which is why outline is darker than border.
    outline: { value: { _light: "{colors.gray.500}", _dark: "{colors.gray.400}" } },
    outlineVariant: { value: { _light: "{colors.gray.200}", _dark: "{colors.gray.700}" } },

    // Light primary is pasture.700, not .600: .600 measures 3.88:1 on white
    // and fails AA as text, which P1's color="primary" nav state relies on.
    primary: {
      DEFAULT: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.400}" } },
      hover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
      active: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.200}" } },
    },
    onPrimary: { value: { _light: "{colors.white}", _dark: "{colors.pasture.900}" } },
    primaryContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onPrimaryContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    // Deliberately identical to primary: the brand colour is green, so success
    // and brand read the same. Kept as separate roles so either can move alone.
    success: {
      DEFAULT: { value: { _light: "{colors.pasture.700}", _dark: "{colors.pasture.400}" } },
      hover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
      active: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.200}" } },
    },
    onSuccess: { value: { _light: "{colors.white}", _dark: "{colors.pasture.900}" } },
    successContainer: { value: { _light: "{colors.pasture.100}", _dark: "{colors.pasture.800}" } },
    onSuccessContainer: { value: { _light: "{colors.pasture.900}", _dark: "{colors.pasture.100}" } },

    danger: {
      DEFAULT: { value: { _light: "{colors.danger.600}", _dark: "{colors.danger.400}" } },
      hover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
      active: { value: { _light: "{colors.danger.800}", _dark: "{colors.danger.200}" } },
    },
    onDanger: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    dangerContainer: { value: { _light: "{colors.danger.100}", _dark: "{colors.danger.800}" } },
    onDangerContainer: { value: { _light: "{colors.danger.900}", _dark: "{colors.danger.100}" } },

    // A fill role, not a text role: only .800 and .900 clear 4.5:1 on white,
    // and both read rust rather than yellow. Warning-coloured *text* goes on
    // warningContainer via onWarningContainer.
    warning: {
      DEFAULT: { value: { _light: "{colors.warning.500}", _dark: "{colors.warning.400}" } },
      hover: { value: { _light: "{colors.warning.600}", _dark: "{colors.warning.300}" } },
      active: { value: { _light: "{colors.warning.700}", _dark: "{colors.warning.200}" } },
    },
    onWarning: { value: { _light: "{colors.black}", _dark: "{colors.black}" } },
    warningContainer: { value: { _light: "{colors.warning.100}", _dark: "{colors.warning.800}" } },
    onWarningContainer: { value: { _light: "{colors.warning.900}", _dark: "{colors.warning.100}" } },

    info: {
      DEFAULT: { value: { _light: "{colors.blue.600}", _dark: "{colors.blue.400}" } },
      hover: { value: { _light: "{colors.blue.700}", _dark: "{colors.blue.300}" } },
      active: { value: { _light: "{colors.blue.800}", _dark: "{colors.blue.200}" } },
    },
    onInfo: { value: { _light: "{colors.white}", _dark: "{colors.gray.900}" } },
    infoContainer: { value: { _light: "{colors.blue.100}", _dark: "{colors.blue.800}" } },
    onInfoContainer: { value: { _light: "{colors.blue.900}", _dark: "{colors.blue.100}" } },

    // Flat aliases kept pointing at the same ramp steps as the nested tokens
    // above, so P1's call sites need no edit. P5 migrates them to full paths.
    primaryHover: { value: { _light: "{colors.pasture.800}", _dark: "{colors.pasture.300}" } },
    dangerHover: { value: { _light: "{colors.danger.700}", _dark: "{colors.danger.300}" } },
  },

  // Named by role, not by number. Reserved for genuinely floating elements —
  // cards and rails use surfaceContainer tonal levels instead, and overlays
  // use translucency plus backdrop blur.
  shadows: {
    card: {
      value: {
        _light: "0 1px 2px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.10)",
        _dark: "0 1px 2px rgba(0,0,0,0.40)",
      },
    },
    popover: {
      value: {
        _light: "0 4px 6px -2px rgba(0,0,0,0.05), 0 10px 15px -3px rgba(0,0,0,0.10)",
        _dark: "0 10px 15px -3px rgba(0,0,0,0.50)",
      },
    },
    dialog: {
      value: {
        _light: "0 10px 15px -3px rgba(0,0,0,0.10), 0 25px 50px -12px rgba(0,0,0,0.25)",
        _dark: "0 25px 50px -12px rgba(0,0,0,0.60)",
      },
    },
    drawer: {
      value: {
        _light: "0 20px 25px -5px rgba(0,0,0,0.10), 0 8px 10px -6px rgba(0,0,0,0.10)",
        _dark: "0 20px 25px -5px rgba(0,0,0,0.55)",
      },
    },
  },
}
```

- [ ] **Step 2: Copy to `admin` and confirm identity**

```bash
cd /home/samuel/code/sator
cp app/src/theme/semantic.ts admin/src/theme/semantic.ts
diff app/src/theme/semantic.ts admin/src/theme/semantic.ts && echo "semantic.ts identical"
```

Expected: `semantic.ts identical`.

- [ ] **Step 3: Typecheck both apps**

Run: `cd app && npx tsc -b --noEmit` then `cd ../admin && npx tsc -b --noEmit`
Expected: no output, exit 0 in both.

- [ ] **Step 4: Commit**

```bash
cd /home/samuel/code/sator
git add app/src/theme/semantic.ts admin/src/theme/semantic.ts
git commit -m "feat(app,admin): add M3 semantic colour roles and role-named shadows"
```

---

### Task 4: Per-app recipes

**Files:**
- Create: `app/src/theme/recipes.ts`
- Create: `admin/src/theme/recipes.ts`
- Read: `app/src/theme.ts:67-244` and `admin/src/theme.ts:75-227` (source of the recipes; do not delete `theme.ts` yet — Task 5 does)

**Interfaces:**
- Consumes: nothing at import time.
- Produces: `export const slotRecipes`, consumed by `theme/index.ts` in Task 5 as `theme: { slotRecipes, ... }`.

**Context for the implementer**

This file is **intentionally not CI-guarded**. `admin` will need a compact `DataTable` variant and `app` will need a bottom-sheet recipe with no admin equivalent; forcing them identical would mean shipping dead recipes in one app or abandoning recipes altogether.

The move is otherwise **verbatim**. Copy each `slotRecipes` entry across unchanged. There is exactly one intentional edit, and it applies to `admin` only:

`admin`'s `dialog.content.maxH` at the `sm` breakpoint is `"90vh"`. The positioner directly above it sets `pt: { base: "10vh", sm: "20vh" }`, so `20vh + 90vh = 110vh` and a dialog tall enough to hit the cap pushes its own footer off screen. `app` already has the corrected `"76vh"` with the arithmetic in a comment. Change `admin`'s to `"76vh"` and carry `app`'s comment across.

`app` has a `popover` recipe that `admin` lacks. Leave that asymmetry alone — this task moves code, it does not add recipes to either app.

Do not retarget any recipe at the new tokens from Task 2 or 3. Migrating recipes onto role tokens is P5's sweep. Changing them here would make a behaviour change hide inside a file move.

- [ ] **Step 1: Create `app/src/theme/recipes.ts`**

Copy the entire `slotRecipes` object from `app/src/theme.ts` (lines 67–244, the `slotRecipes: { ... }` value) into a new file, unchanged, wrapped as an export:

```ts
// Per-app, deliberately NOT byte-identical with admin's copy and not CI-guarded:
// admin needs a compact DataTable variant and app needs a bottom sheet, neither
// of which has an equivalent in the other app.
//
// Moved verbatim from the former src/theme.ts. Retargeting these at the new
// semantic roles is P5's sweep, not this move.

export const slotRecipes = {
  drawer: { /* ...exact contents from app/src/theme.ts... */ },
  select: { /* ... */ },
  dialog: { /* ... */ },
  tooltip: { /* ... */ },
  popover: { /* ... */ },
  toast: { /* ... */ },
}
```

Fill each entry with the exact object from `app/src/theme.ts`, including its existing comments. Nothing about `app`'s recipes changes.

- [ ] **Step 2: Create `admin/src/theme/recipes.ts`**

Same move from `admin/src/theme.ts` (lines 75–227): `drawer`, `select`, `dialog`, `tooltip`, `toast` — `admin` has no `popover` recipe. Use the same header comment.

Then apply the one intentional edit, in `dialog.content`:

```ts
          content: {
            bg: "surface",
            color: "text",
            borderRadius: "xl",
            boxShadow: "2xl",
            maxW: { base: "calc(100vw - 2rem)", sm: "md", md: "lg" },
            // The positioner above adds a 10vh/20vh top padding, so maxH must
            // leave room for it (plus the 4-unit margin below) or a dialog tall
            // enough to hit the cap pushes its own footer off screen.
            maxH: { base: "calc(80vh - 2rem)", sm: "76vh" },
            m: { base: 0, sm: 4 },
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          },
```

- [ ] **Step 3: Verify the move lost nothing**

```bash
cd /home/samuel/code/sator
for app in app admin; do
  echo "--- $app ---"
  grep -c 'slots:' $app/src/theme.ts $app/src/theme/recipes.ts
done
```

Expected: the two counts match within each app (`app` 6 and 6, `admin` 5 and 5). A mismatch means a recipe was dropped in the copy.

- [ ] **Step 4: Confirm the only admin recipe change is the one intended**

```bash
cd /home/samuel/code/sator
grep -n '90vh' admin/src/theme/recipes.ts || echo "admin dialog maxH drift reconciled"
```

Expected: `admin dialog maxH drift reconciled`.

- [ ] **Step 5: Typecheck both apps**

Run: `cd app && npx tsc -b --noEmit` then `cd ../admin && npx tsc -b --noEmit`
Expected: no output, exit 0 in both. `theme.ts` still exists and still holds its own copy of the recipes at this point; that duplication is resolved in Task 5.

- [ ] **Step 6: Commit**

```bash
cd /home/samuel/code/sator
git add app/src/theme/recipes.ts admin/src/theme/recipes.ts
git commit -m "refactor(app,admin): extract slot recipes and fix admin's dialog max height"
```

---

### Task 5: Assemble the system and retire `theme.ts`

**Files:**
- Create: `app/src/theme/index.ts`
- Create: `admin/src/theme/index.ts`
- Create: `app/src/theme/theme.test.ts`
- Create: `admin/src/theme/theme.test.ts` (via `cp`)
- Delete: `app/src/theme.ts`
- Delete: `admin/src/theme.ts`
- Modify: `app/src/components/ui/provider.tsx:7`
- Modify: `admin/src/components/ui/provider.tsx:7`

**Interfaces:**
- Consumes: `breakpoints`, `tokens`, `textStyles` from `./tokens`; `semanticTokens` from `./semantic`; `slotRecipes` from `./recipes`.
- Produces: `export const system` — the same name the two `provider.tsx` files already import, so the only call-site change is the module specifier.

**Context for the implementer**

`src/components/ui/provider.tsx` is the **only** importer of the theme in either app — verified by grep across both `src/` trees. So retiring `theme.ts` is a two-line change plus a delete.

The import specifier is currently `"@/theme.ts"` with an explicit extension. Change it to `"@/theme"`, which resolves to `src/theme/index.ts`. Do not write `"@/theme/index.ts"`.

`globalCss` moves here from `theme.ts` unchanged, with two additions:

**The `#root` safe-area rule goes into both apps.** `app` has it, `admin` does not — that is drift #1. It is a landscape-notch guard and is inert on hardware without a notch. Keep `app`'s existing comment; it explains why the horizontal *gutters* are not here.

**`prefers-reduced-motion` is handled once, globally, here.** Today only `index.html`'s boot screen respects it. The rule collapses transition and animation durations rather than setting `animation: none`, because zeroing the duration still fires the animation's completion event — components that wait on `animationend` to unmount (Chakra's dialog and drawer do) would otherwise hang open forever. Use `0.01ms`, not `0s`, for the same reason. `MotionConfig reducedMotion="user"` for the JS springs is P3's, not this task's.

`admin`'s `[data-part='badge']` `globalCss` rule stays `admin`-only.

- [ ] **Step 1: Write the failing test**

Create `app/src/theme/theme.test.ts`:

```ts
import { describe, it, expect } from 'vitest'
import { system } from './index'

// Chakra kebab-cases a token path into its CSS variable, so `onPrimary`
// becomes --chakra-colors-on-primary. An unresolved token does NOT throw —
// system.css() passes the name through as a raw string — so every assertion
// here compares against the var() form. A raw name means the token is missing.
const colorVar = (role: string) =>
  `var(--chakra-colors-${role.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/\./g, '-').toLowerCase()})`

describe('theme system', () => {
  it('resolves the primary role to the AA-passing pasture step', () => {
    // pasture.600 measures 3.88:1 on white and fails AA as text; .700 is 6.41:1.
    expect(system.css({ color: 'primary' })).toEqual({ color: 'var(--chakra-colors-primary)' })
  })

  it('keeps the flat aliases P1 call sites use', () => {
    // Without these the name passes through as a raw string and the colour
    // silently falls back to inherited — no build error, just wrong pixels.
    expect(system.css({ color: 'muted' })).toEqual({ color: 'var(--chakra-colors-muted)' })
    expect(system.css({ color: 'primaryHover' })).toEqual({ color: 'var(--chakra-colors-primary-hover)' })
    expect(system.css({ color: 'dangerHover' })).toEqual({ color: 'var(--chakra-colors-danger-hover)' })
  })

  it('keeps each flat alias on the same variable as its nested token', () => {
    // They kebab-case to the same CSS variable, so they cannot be allowed to
    // hold different values — only one declaration would survive.
    expect(system.css({ color: 'primaryHover' })).toEqual(system.css({ color: 'primary.hover' }))
    expect(system.css({ color: 'dangerHover' })).toEqual(system.css({ color: 'danger.hover' }))
  })

  it('exposes the M3 on* and container roles', () => {
    for (const role of [
      'onPrimary', 'onDanger', 'onWarning', 'onSuccess', 'onInfo',
      'primaryContainer', 'onPrimaryContainer',
      'successContainer', 'onSuccessContainer',
      'dangerContainer', 'onDangerContainer',
      'warningContainer', 'onWarningContainer',
      'infoContainer', 'onInfoContainer',
      'outline', 'outlineVariant',
    ]) {
      expect(system.css({ color: role })).toEqual({ color: colorVar(role) })
    }
  })

  it('exposes hover and active steps on every interactive role', () => {
    for (const role of ['primary', 'success', 'danger', 'warning', 'info']) {
      for (const step of ['hover', 'active']) {
        expect(system.css({ color: `${role}.${step}` })).toEqual({ color: colorVar(`${role}.${step}`) })
      }
    }
  })

  it('exposes tonal surface container levels', () => {
    // bg also emits a --bg-currentcolor custom property, so match the one key.
    expect(system.css({ bg: 'surfaceContainer' })).toMatchObject({
      background: 'var(--chakra-colors-surface-container)',
    })
    expect(system.css({ bg: 'surfaceContainer.high' })).toMatchObject({
      background: 'var(--chakra-colors-surface-container-high)',
    })
    expect(system.css({ bg: 'surfaceContainer.lowest' })).toMatchObject({
      background: 'var(--chakra-colors-surface-container-lowest)',
    })
  })

  it('expands a textStyle into all four type properties', () => {
    expect(system.css({ textStyle: 'body.large' })).toEqual({
      fontSize: '1rem',
      lineHeight: '1.5rem',
      fontWeight: '400',
      letterSpacing: '0.03125em',
    })
  })

  it('resolves safe-area insets as raw env() values', () => {
    expect(system.token('spacing.safeBottom')).toBe('env(safe-area-inset-bottom)')
    expect(system.token('spacing.safeTop')).toBe('env(safe-area-inset-top)')
  })

  it('resolves the shared layout and icon scales', () => {
    expect(system.token('spacing.gutter')).toBe('1rem')
    expect(system.token('spacing.stack')).toBe('1.5rem')
    expect(system.token('spacing.section')).toBe('2rem')
    expect(system.token('sizes.icon.md')).toBe('1.5rem')
    expect(system.token('sizes.touch')).toBe('44px')
  })

  it('resolves role-named shadows', () => {
    for (const role of ['card', 'popover', 'dialog', 'drawer']) {
      expect(system.css({ boxShadow: role })).toEqual({ boxShadow: `var(--chakra-shadows-${role})` })
    }
  })

  it('collapses motion under prefers-reduced-motion without cancelling it', () => {
    // The system object exposes globalCss through getGlobalCss(), not as a
    // property — a plain `system.globalCss` read is undefined.
    const rule = JSON.stringify(system.getGlobalCss())
    expect(rule).toContain('prefers-reduced-motion')
    // 0.01ms rather than 0s or animation:none — a cancelled animation never
    // fires animationend, and Chakra's dialog waits on it to unmount.
    expect(rule).toContain('0.01ms')
    expect(rule).not.toContain('"animation":"none"')
  })

  it('guards the landscape notch on the root element', () => {
    const rule = JSON.stringify(system.getGlobalCss())
    expect(rule).toContain('env(safe-area-inset-left)')
    expect(rule).toContain('env(safe-area-inset-right)')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd app && npx vitest run src/theme/theme.test.ts`
Expected: FAIL — `Failed to resolve import "./index"`.

- [ ] **Step 3: Write `app/src/theme/index.ts`**

```ts
import { createSystem, defaultConfig, defineConfig } from "@chakra-ui/react"
import { breakpoints, tokens, textStyles } from "./tokens"
import { semanticTokens } from "./semantic"
import { slotRecipes } from "./recipes"

const config = defineConfig({
  globalCss: {
    "html, body": {
      margin: 0,
      padding: 0,
      backgroundColor: "bg",
      color: "text",
      fontFamily:
        "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    },
    "#root": {
      // Horizontal gutters belong to each route's own Container — applying
      // them here too double-padded every screen. The insets stay: they are
      // the landscape-notch guard.
      paddingLeft: "env(safe-area-inset-left)",
      paddingRight: "env(safe-area-inset-right)",
    },
    "*": {
      boxSizing: "border-box",
      colorScheme: { _light: "light", _dark: "dark" },
    },
    // Collapsed rather than cancelled: a zeroed-out animation still fires
    // animationend, which Chakra's dialog and drawer wait on to unmount.
    // animation: none would leave them open forever.
    "@media (prefers-reduced-motion: reduce)": {
      "*, *::before, *::after": {
        animationDuration: "0.01ms !important",
        animationIterationCount: "1 !important",
        transitionDuration: "0.01ms !important",
        scrollBehavior: "auto !important",
      },
    },
  },
  theme: {
    breakpoints,
    tokens,
    semanticTokens,
    textStyles,
    slotRecipes,
  },
})

export const system = createSystem(defaultConfig, config)
```

- [ ] **Step 4: Point `app`'s provider at the new module**

In `app/src/components/ui/provider.tsx`, change line 7:

```ts
import { system } from "@/theme"
```

- [ ] **Step 5: Delete `app/src/theme.ts`**

```bash
cd /home/samuel/code/sator
git rm app/src/theme.ts
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `cd app && npx vitest run src/theme/theme.test.ts`
Expected: PASS, 12 tests.

Two failure modes worth naming, because the tempting fix is wrong in both:

- The `textStyle` assertion returning `{}` means `textStyles` was passed under `tokens` instead of at `theme` level. It is a sibling of `tokens`, not a child.
- Any colour assertion returning the bare role name instead of a `var(...)` means that token is **missing**, not that the test is wrong. Chakra does not throw on an unresolved token; it passes the string through. Add the token, do not relax the assertion.

- [ ] **Step 7: Write `admin/src/theme/index.ts`**

Identical to `app`'s, plus `admin`'s existing badge rule inside `globalCss`, placed after the `"*"` rule:

```ts
    "[data-part='badge']": {
      colorScheme: { _light: "light", _dark: "dark" },
    },
```

Everything else — imports, `#root` rule, reduced-motion block, `theme` object — matches `app`'s file exactly.

- [ ] **Step 8: Point `admin`'s provider at the new module and delete its `theme.ts`**

In `admin/src/components/ui/provider.tsx`, change line 7 to `import { system } from "@/theme"`, then:

```bash
cd /home/samuel/code/sator
git rm admin/src/theme.ts
cp app/src/theme/theme.test.ts admin/src/theme/theme.test.ts
```

- [ ] **Step 9: Run the test in `admin`**

Run: `cd admin && npx vitest run src/theme/theme.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 10: Full verification in both apps**

```bash
cd /home/samuel/code/sator/app && npm test && npx tsc -b --noEmit && npm run lint && npm run build
cd /home/samuel/code/sator/admin && npm test && npx tsc -b --noEmit && npm run lint && npm run build
```

Expected: `app` fully green on all four. `admin` green on test, tsc and build; `npm run lint` exits non-zero with **exactly 5 errors**, all in `src/components/ui/color-mode.tsx` and `src/components/ui/toaster.tsx`. Record the count you observe. If it is not 5, stop and report — the plan's baseline is wrong or you introduced errors.

Pay attention to the existing suites that render themed components (`app/src/components/layout/MobileNav.test.tsx`, `app/src/components/layout/Footer.test.tsx`, `admin/src/components/layout/Sidebar.test.tsx`, `admin/src/components/layout/MobileNav.test.tsx`). They exercise the `color="primary"` / `color="muted"` call sites the nested-`DEFAULT` shape has to keep working. A failure there means the semantic token shape regressed, not that the test is stale — do not edit those tests to match.

- [ ] **Step 11: Commit**

```bash
cd /home/samuel/code/sator
git add -A app/src admin/src
git commit -m "refactor(app,admin): replace theme.ts with a layered theme module"
```

---

### Task 6: CI drift guard

**Files:**
- Create: `.github/workflows/design-tokens-ci.yml`

**Interfaces:**
- Consumes: the three guarded files from Tasks 1–3.
- Produces: nothing importable.

**Context for the implementer**

This must be its **own** workflow, not a step bolted onto `app-ci.yml` or `admin-ci.yml`. Those two are `paths`-filtered to `app/**` and `admin/**` respectively, so a change to only one app's token file would run only that app's workflow — and a one-sided edit is exactly the failure mode being guarded. The new workflow triggers on either path.

Three separate `diff` steps, one per layer, each with `if: always()` so a failure in the first still reports the other two. The spec's stated reason: a failure should **name the layer that drifted**. A single combined diff would not.

`recipes.ts` is not guarded. Do not add a fourth step.

- [ ] **Step 1: Write the workflow**

Create `.github/workflows/design-tokens-ci.yml`:

```yaml
name: Design Tokens

on:
  push:
    branches: [main, v2, development]
    paths:
      - "app/src/theme/**"
      - "admin/src/theme/**"
      - ".github/workflows/design-tokens-ci.yml"
  pull_request:
    branches: [main, v2, development]
    paths:
      - "app/src/theme/**"
      - "admin/src/theme/**"
      - ".github/workflows/design-tokens-ci.yml"

jobs:
  drift:
    name: Token drift guard
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      # One step per layer so a failure names the layer that drifted. Each
      # runs even if an earlier one failed, so a single run reports all of it.
      - name: Primitive tokens are identical
        if: always()
        run: diff app/src/theme/tokens.ts admin/src/theme/tokens.ts

      - name: Semantic roles are identical
        if: always()
        run: diff app/src/theme/semantic.ts admin/src/theme/semantic.ts

      - name: Motion springs are identical
        if: always()
        run: diff app/src/theme/springs.ts admin/src/theme/springs.ts
```

- [ ] **Step 2: Prove the guard passes on the current tree**

```bash
cd /home/samuel/code/sator
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts \
  && diff app/src/theme/semantic.ts admin/src/theme/semantic.ts \
  && diff app/src/theme/springs.ts admin/src/theme/springs.ts \
  && echo "all three layers identical"
```

Expected: `all three layers identical`.

- [ ] **Step 3: Prove the guard fails on a one-character difference**

```bash
cd /home/samuel/code/sator
sed -i 's/gutter: { value: "1rem" }/gutter: { value: "2rem" }/' admin/src/theme/tokens.ts
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts; echo "exit=$?"
```

Expected: a diff showing the `gutter` line, and `exit=1`. If `exit=0`, the guard is worthless — stop and report.

- [ ] **Step 4: Revert the intentional break**

```bash
cd /home/samuel/code/sator
git checkout admin/src/theme/tokens.ts
diff app/src/theme/tokens.ts admin/src/theme/tokens.ts && echo "reverted, identical again"
```

Expected: `reverted, identical again`. Confirm `git status` shows no modification to `admin/src/theme/tokens.ts` before continuing.

- [ ] **Step 5: Commit**

```bash
cd /home/samuel/code/sator
git add .github/workflows/design-tokens-ci.yml
git commit -m "ci: fail when the guarded design token layers drift between apps"
```

---

## Done when

- Both apps have `src/theme/{tokens,semantic,springs,recipes,index}.ts` and no `src/theme.ts`.
- `diff` reports no difference for `tokens.ts`, `semantic.ts` and `springs.ts` across the two apps, and reports a difference when one character is changed.
- `npm test`, `npx tsc -b --noEmit` and `npm run build` pass in both apps; `npm run lint` passes in `app` and carries exactly its 5 pre-existing errors in `admin`.
- No new npm dependency, no `VERSION` bump, no i18n key added.

## Model assignment

| Task | Model | Reasoning |
|---|---|---|
| 1 — springs | cheap | Complete literal code for implementation and test, plus a `cp`. The one judgment call (compute vs hardcode the coefficient) is settled in the task's context block. |
| 2 — tokens | cheap | Pure data, fully literal, no decisions left. |
| 3 — semantic | **capable** | Longest literal block in the plan and the one carrying a deliberate behaviour change (`primary` 600 → 700). An implementer that "tidies" a role, drops a flat alias, or collapses `border` and `outline` breaks P1 call sites or a measured contrast floor. Needs enough judgment to notice when an edit contradicts the ratio table. |
| 4 — recipes | **capable** | The only task without literal code for its main body — it is a verbatim move of ~180 lines from a file the implementer has to read, with exactly one intentional edit inside it. High risk of silently dropping a recipe or "improving" one in passing. |
| 5 — assembly | **capable** | Deletes files, rewires the single importer in each app, and is where every earlier task's output first gets exercised. Also the first place a real test failure can surface, and the plan explicitly forbids the tempting fix (editing the P1 layout tests). |
| 6 — CI guard | cheap | Literal YAML plus four mechanical shell checks, including a self-verifying failure test. |
