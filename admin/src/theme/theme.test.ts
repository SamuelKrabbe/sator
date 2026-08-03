import { describe, it, expect } from 'vitest'
import { system } from './index'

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

describe('theme system', () => {
  it('resolves the primary role to the AA-passing pasture step', () => {
    // pasture.600 measures 3.88:1 on white and fails AA as text; .700 is 6.41:1.
    // The ramp step has to be pinned directly: --chakra-colors-primary is the
    // same variable either way, so the css() form cannot tell the two apart.
    const primary = system.tokens.getByName('colors.primary')
    expect(conditionsOf(primary)).toEqual({
      _light: '{colors.pasture.700}',
      _dark: '{colors.pasture.400}',
    })
    expect(primary?.value).toBe('var(--chakra-colors-pasture-400)')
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

  it('resolves role-named shadows', () => {
    for (const role of ['card', 'popover', 'dialog', 'drawer']) {
      expect(system.css({ boxShadow: role })).toEqual({ boxShadow: `var(--chakra-shadows-${role})` })
    }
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
  })

  it('leaves Chakra\'s radii resolvable so the migration can be gradual', () => {
    // 32 call sites still say borderRadius="md". Overriding that key instead of
    // adding new names would have reshaped all of them with no reviewable diff.
    expect(system.token('radii.md')).toBeDefined()
    expect(system.token('radii.md')).not.toBe('14px')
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
})
