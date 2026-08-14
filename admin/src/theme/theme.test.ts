import { describe, it, expect } from 'vitest'
import { system } from './index'
import { slotRecipes } from './recipes'
// Vite's ?raw loader rather than node:fs: admin/ has no @types/node, and this
// file is diffed byte-identical against admin/'s copy in CI.
import bootHtml from '../../index.html?raw'

// Chakra kebab-cases a token path into its CSS variable, so `onPrimary`
// becomes --chakra-colors-on-primary. An unresolved token does NOT throw —
// system.css() passes the name through as a raw string — so every assertion
// here compares against the var() form. A raw name means the token is missing.
const colorVar = (role: string) =>
  `var(--chakra-colors-${role.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/\./g, '-').toLowerCase()})`

// A token's `value` carries only the last-declared condition (`_dark` here), so
// the per-mode references are what pin a light-mode ramp step.
const conditionsOf = (token: ReturnType<typeof system.tokens.getByName>) =>
  (token?.extensions as { conditions?: Record<string, string> } | undefined)?.conditions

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

// OKLCH rather than HSL: HSL lightness is not perceptual, so evenly spaced HSL
// steps still read as an uneven ramp. This is what lets a ramp be asserted as
// a ramp instead of as ten unrelated hex values.
const oklch = (hex: string) => {
  const m = hex.replace('#', '').match(/.{2}/g)
  if (!m) throw new Error(`not a hex colour: ${hex}`)
  const [r, g, b] = m.map((h) => {
    const c = parseInt(h, 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m_ - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m_ + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m_ - 0.808675766 * s
  return { L, C: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 }
}

describe('theme system', () => {
  it('resolves the primary role to the pasture step that clears the outdoor floor', () => {
    // app/ is read in direct sunlight, so light-mode text targets 7:1, not
    // AA's 4.5. pasture.600 measures 4.77:1; .700 is 7.25:1.
    // The ramp step has to be pinned directly: --chakra-colors-primary is the
    // same variable either way, so the css() form cannot tell the two apart.
    //
    // Only the conditions are asserted. `primary.value` holds whichever branch
    // Chakra's flattening happened to keep — 3.33 kept _dark, 3.36 keeps
    // _light — which is an internal, not a fact about this theme.
    const primary = system.tokens.getByName('colors.primary')
    expect(conditionsOf(primary)).toEqual({
      _light: '{colors.pasture.700}',
      _dark: '{colors.pasture.400}',
    })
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
    // hold different values — only one declaration would survive. Comparing
    // css() output is vacuous: it returns the variable name, which is identical
    // by construction even when the two tokens hold different colours.
    for (const [flat, nested] of [
      ['colors.primaryHover', 'colors.primary.hover'],
      ['colors.dangerHover', 'colors.danger.hover'],
    ]) {
      const alias = system.tokens.getByName(flat)
      const token = system.tokens.getByName(nested)
      // Guards the other way this can go vacuous: a typo'd name on both sides
      // would otherwise compare undefined to undefined and pass.
      expect(alias?.value).toBeDefined()
      expect(token?.value).toBeDefined()
      expect(alias?.value).toBe(token?.value)
      expect(conditionsOf(alias)).toBeDefined()
      expect(conditionsOf(alias)).toEqual(conditionsOf(token))
    }
  })

  it('exposes the M3 on* and container roles', () => {
    for (const role of [
      'onPrimary', 'onDanger', 'onWarning', 'onSuccess', 'onInfo',
      'primaryContainer', 'onPrimaryContainer',
      'secondaryContainer', 'onSecondaryContainer',
      'successContainer', 'onSuccessContainer',
      'dangerContainer', 'onDangerContainer',
      'warningContainer', 'onWarningContainer',
      'infoContainer', 'onInfoContainer',
      'outline', 'outlineVariant',
    ]) {
      expect(system.css({ color: role })).toEqual({ color: colorVar(role) })
    }
  })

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

  it('resolves outline against every surfaceContainer level, not just bg', () => {
    // The outline role shipped too light because it was measured against one
    // background only. Every level of the ladder it can sit on has to exist
    // alongside it, or a later contrast audit silently skips the missing pair.
    expect(system.css({ color: 'outline' })).toEqual({ color: 'var(--chakra-colors-outline)' })
    for (const level of ['lowest', 'low', 'DEFAULT', 'high', 'highest']) {
      const path = level === 'DEFAULT' ? 'surfaceContainer' : `surfaceContainer.${level}`
      expect(system.css({ bg: path })).toMatchObject({ background: colorVar(path) })
    }
  })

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

  it('resolves the off-scale weight roles through the named fontWeight tokens', () => {
    // sectionTitle, label and metric point at fontWeights.section/label/metric
    // by name rather than repeating the literal — this is what proves the
    // token is actually wired to a consumer instead of sitting orphaned.
    expect((system.css({ textStyle: 'sectionTitle' }) as Record<string, string>).fontWeight)
      .toBe('var(--chakra-font-weights-section)')
    expect((system.css({ textStyle: 'label' }) as Record<string, string>).fontWeight)
      .toBe('var(--chakra-font-weights-label)')
    expect((system.css({ textStyle: 'metric' }) as Record<string, string>).fontWeight)
      .toBe('var(--chakra-font-weights-metric)')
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

  it('keeps dark muted legible on every tonal surface it can sit on', () => {
    // gray.400 measured 3.01:1 on surfaceContainer.highest (gray.600). That
    // pair was only ever checked as `outline`, where the floor is 3:1 and it
    // passed by 0.01 — as text the floor is 4.5 and it did not.
    const muted = system.token('colors.gray.300') as string
    for (const step of ['gray.900', 'gray.800', 'gray.700', 'gray.600']) {
      const surface = system.token(`colors.${step}`) as string
      expect(contrast(muted, surface)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('pins muted to the ramp steps that clear the floor in both modes', () => {
    const token = system.tokens.getByName('colors.muted')
    expect(conditionsOf(token)).toEqual({
      _light: '{colors.gray.600}',
      _dark: '{colors.gray.300}',
    })
  })

  it('declares its own neutral ramp rather than inheriting Chakra\'s Zinc', () => {
    // Chakra's default gray is Zinc at OKLCH hue 286 — blue-violet under a
    // green accent. Sator's is hue 150, holding Zinc's exact lightness so no
    // contrast relationship measured in P2 shifts. Asserted by value: an
    // override that silently failed to merge would still resolve to *a*
    // colour, just the wrong one.
    expect(system.token('colors.gray.600')).toBe('#4E554F')
    expect(system.token('colors.gray.900')).toBe('#151A16')
  })

  it('clears the outdoor 7:1 floor for primary in both modes', () => {
    const white = '#FFFFFF'
    expect(contrast(system.token('colors.pasture.700') as string, white)).toBeGreaterThanOrEqual(7)
    expect(
      contrast(system.token('colors.pasture.400') as string, system.token('colors.gray.900') as string),
    ).toBeGreaterThanOrEqual(7)
  })

  it('holds one hue across the pasture ramp', () => {
    // The shipped ramp drifted 155 -> 160 -> 144 and its lightness steps ran
    // 5.3 at the light end against 13.5 at the dark end, so "one step darker"
    // was not a predictable move. Both are asserted because either alone can
    // regress while the other holds.
    const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]
    const ramp = steps.map((s) => system.token(`colors.pasture.${s}`) as string)
    const hues = ramp.map((hex) => oklch(hex).h)
    for (const h of hues) expect(Math.abs(h - 150)).toBeLessThan(1.5)

    const lightnesses = ramp.map((hex) => oklch(hex).L)
    const deltas = lightnesses.slice(1).map((l, i) => lightnesses[i] - l)
    for (const d of deltas) expect(d).toBeGreaterThan(0)
    // Evenness expressed as a ratio rather than absolute bounds, so the
    // assertion survives a deliberate retune of the whole ramp. The old ramp
    // ran 2.55x between its smallest and largest step; this one is under 1.8x.
    expect(Math.max(...deltas) / Math.min(...deltas)).toBeLessThan(2)
  })

  // `brand` is a domain entity here — partners own brands — so a brandPlate
  // role would name only half of what this plate carries: the footer plates
  // partner artwork, the grids plate both.
  it('names the plate for the artwork it carries, partner or brand', () => {
    expect(system.tokens.getByName('colors.logoPlate')).toBeDefined()
    expect(system.tokens.getByName('colors.onLogoPlate')).toBeDefined()
    expect(system.tokens.getByName('colors.brandPlate')).toBeUndefined()
  })

  it('retires the card shadow and keeps the floating ones', () => {
    // Cards read as depth through tonal surface plus a hairline. A shadow role
    // with no consumer is how the numeric ones survived P2.
    expect(system.tokens.getByName('shadows.card')).toBeUndefined()
    for (const role of ['popover', 'dialog', 'drawer']) {
      expect(system.css({ boxShadow: role })).toEqual({ boxShadow: `var(--chakra-shadows-${role})` })
    }
  })

  it('never leaves the blurred backdrop above its own positioner', () => {
    // zag's syncZIndex copies the content's computed z-index onto the
    // backdrop's --z-index on open. A positioner pinned to a lower token than
    // the content therefore ends up *under* the backdrop, and the backdrop's
    // blur(4px) lands on the panel it is supposed to be behind. Equal values
    // are correct: DOM order then puts the positioner on top.
    for (const role of ['drawer', 'dialog'] as const) {
      const base = system.getSlotRecipe(role).base as Record<string, Record<string, unknown>>
      expect(base.backdrop.backdropFilter).toBe('blur(4px)')
      expect(base.positioner.zIndex).toBe(base.content.zIndex)
    }
    // The drawer half above cannot fail on its own: Chakra's own drawer
    // recipe already sets both slots to the literal "modal" token, so the
    // equality holds whether or not Sator's recipe touches zIndex at all.
    // Re-introducing `positioner: { zIndex: "modal" }` here would be inert —
    // it would still equal content's default and the check above would
    // still pass — so the only way to actually catch that regression is to
    // assert directly against Sator's own recipe source, where the comment
    // above says positioner's zIndex is deliberately left unset.
    expect((slotRecipes.drawer.base as Record<string, unknown>).positioner).toBeUndefined()
  })

  it('collapses motion under prefers-reduced-motion without cancelling it', () => {
    // The system object exposes globalCss through getGlobalCss(), not as a
    // property — a plain `system.globalCss` read is undefined. Chakra wraps the
    // whole thing in `@layer base` and prefixes each selector with `&`.
    //
    // Asserted as object shape rather than a substring of the serialised form:
    // a substring match cannot tell a media query that correctly wraps the
    // universal selector from one whose nesting broke and matches nothing.
    type Css = Record<string, unknown>
    const base = (system.getGlobalCss() as Css)['@layer base'] as Css
    const universal = base['&*, &*::before, &*::after'] as Css
    expect(universal).toBeDefined()
    const reduced = universal['@media (prefers-reduced-motion: reduce)'] as Record<string, string>
    expect(reduced).toBeDefined()
    // 0.01ms rather than 0s or animation:none — a cancelled animation never
    // fires animationend, and Chakra's dialog waits on it to unmount.
    expect(reduced.animationDuration).toBe('0.01ms !important')
    expect(reduced.transitionDuration).toBe('0.01ms !important')
    expect(reduced.animation).toBeUndefined()
    expect(JSON.stringify(system.getGlobalCss())).not.toContain('"animation":"none"')
  })

  it('guards the landscape notch on the root element', () => {
    const rule = JSON.stringify(system.getGlobalCss())
    expect(rule).toContain('env(safe-area-inset-left)')
    expect(rule).toContain('env(safe-area-inset-right)')
  })

  it('resolves Sator\'s own radius scale', () => {
    expect(system.token('radii.control')).toBe('8px')
    expect(system.token('radii.surface')).toBe('14px')
    // M3's specified indicator shapes: 16dp bar/rail, 28dp drawer.
    expect(system.token('radii.indicator')).toBe('16px')
    expect(system.token('radii.indicatorLarge')).toBe('28px')
  })

  it('leaves Chakra\'s radii resolvable so the migration can be gradual', () => {
    // 32 call sites still say borderRadius="md". Overriding that key instead of
    // adding new names would have reshaped all of them with no reviewable diff.
    expect(system.token('radii.md')).toBeDefined()
    expect(system.token('radii.md')).not.toBe('14px')
  })

  it('paints every recipe surface on the Sator radii scale', () => {
    const surfaces = ['dialog', 'tooltip', 'popover', 'toast'] as const
    for (const slot of surfaces) {
      const recipe = slotRecipes[slot as keyof typeof slotRecipes]
      if (!recipe) continue
      const json = JSON.stringify(recipe)
      expect(json).not.toMatch(/"borderRadius":\s*"(xs|sm|md|lg|xl|2xl|3xl)"/)
    }
  })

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
    expect(ring.outlineColor).toBe('var(--chakra-colors-primary)')
    expect(ring.outlineOffset).toBe('2px')
    expect(Object.keys(base).some((k) => k.includes(':focus') && !k.includes(':focus-visible'))).toBe(false)
  })

  it("keeps index.html's boot styles inside a cascade layer", () => {
    // Unlayered CSS outranks every layer, so an unwrapped `body { background }`
    // here beat @layer base and froze the page background at whatever data-boot
    // said on load — the theme toggle then repainted only part of the screen.
    const style = bootHtml.slice(bootHtml.indexOf('<style>'), bootHtml.indexOf('</style>'))
    expect(style).toContain('@layer boot {')
    const rules = style.slice(style.indexOf('@layer boot {'))
    expect(rules.includes('body {')).toBe(true)
    // Every rule sits inside the layer: nothing survives after it closes.
    expect(rules.trimEnd().endsWith('}')).toBe(true)
  })
})
