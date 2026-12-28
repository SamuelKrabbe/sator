import { describe, it, expect } from 'vitest'
import { system } from './index'
import { slotRecipes } from './recipes'
// O loader ?raw do Vite em vez de node:fs: o admin/ não tem @types/node, e este
// arquivo é comparado byte a byte com a cópia do admin/ no CI.
import bootHtml from '../../index.html?raw'

// Um token não resolvido não lança (o css() devolve o nome), então toda asserção
// compara a forma var(). Um nome cru significa token ausente.
const colorVar = (role: string) =>
  `var(--chakra-colors-${role.replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/\./g, '-').toLowerCase()})`

// O `value` de um token só traz a última condição declarada (`_dark` aqui), então
// as referências por modo é que fixam um passo da rampa no modo claro.
const conditionsOf = (token: ReturnType<typeof system.tokens.getByName>) =>
  (token?.extensions as { conditions?: Record<string, string> } | undefined)?.conditions

// Luminância relativa e razão de contraste do WCAG 2.x, calculadas dos valores
// resolvidos para a asserção sobreviver a um reajuste da rampa.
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

// OKLCH porque a luminosidade do HSL não é perceptual: passos uniformes em HSL ainda
// parecem uma rampa irregular.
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
    // Lido sob o sol, então texto claro mira 7:1, não os 4,5 do AA. Fixa o passo da rampa:
    // os dois ramos resolvem para a mesma variável, e o css() não os distingue.
    const primary = system.tokens.getByName('colors.primary')
    expect(conditionsOf(primary)).toEqual({
      _light: '{colors.pasture.700}',
      _dark: '{colors.pasture.400}',
    })
    expect(system.css({ color: 'primary' })).toEqual({ color: 'var(--chakra-colors-primary)' })
  })

  it('keeps the flat aliases P1 call sites use', () => {
    // Sem estes o nome passa como string crua e a cor cai em silêncio para a herdada:
    // sem erro de build, só pixels errados.
    expect(system.css({ color: 'muted' })).toEqual({ color: 'var(--chakra-colors-muted)' })
    expect(system.css({ color: 'primaryHover' })).toEqual({ color: 'var(--chakra-colors-primary-hover)' })
    expect(system.css({ color: 'dangerHover' })).toEqual({ color: 'var(--chakra-colors-danger-hover)' })
  })

  it('keeps each flat alias on the same variable as its nested token', () => {
    // Mesma variável CSS, então valores diferentes descartariam uma declaração em silêncio.
    // Comparar css() é vazio: devolve o mesmo nome de variável.
    for (const [flat, nested] of [
      ['colors.primaryHover', 'colors.primary.hover'],
      ['colors.dangerHover', 'colors.danger.hover'],
    ]) {
      const alias = system.tokens.getByName(flat)
      const token = system.tokens.getByName(nested)
      // Guarda a outra forma de isto ficar vazio: um nome com erro dos dois lados
      // compararia undefined com undefined e passaria.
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
    // Um só matiz de marca, então secondaryContainer resolve para os passos de primaryContainer.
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
    // bg também emite uma custom property --bg-currentcolor, então casa a chave única.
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
    // O outline saiu claro demais, medido contra um fundo só: todo nível em que ele pode
    // ficar tem de estar aqui, senão uma auditoria pula o par.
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
      // Um textStyle não resolvido devolve {} em silêncio em vez de lançar, então a
      // presença de um fontSize real é o que prova que o papel existe.
      expect(css.fontSize).toMatch(/rem$/)
      expect(css.lineHeight).toMatch(/rem$/)
    }
  })

  it('resolves the off-scale weight roles through the named fontWeight tokens', () => {
    // Referenciado pelo nome, não por literal, o que prova que o token tem consumidor.
    expect((system.css({ textStyle: 'sectionTitle' }) as Record<string, string>).fontWeight)
      .toBe('var(--chakra-font-weights-section)')
    expect((system.css({ textStyle: 'label' }) as Record<string, string>).fontWeight)
      .toBe('var(--chakra-font-weights-label)')
    expect((system.css({ textStyle: 'metric' }) as Record<string, string>).fontWeight)
      .toBe('var(--chakra-font-weights-metric)')
  })

  it('gives the metric role tabular figures', () => {
    // O número do resultado recalcula no lugar; dígitos proporcionais o fazem tremer na
    // horizontal quando o valor muda.
    const css = system.css({ textStyle: 'metric' }) as Record<string, string>
    expect(css.fontVariantNumeric).toBe('tabular-nums')
  })

  it('drops the unused M3 fifteen-style scale', () => {
    // Mantido como asserção, não nota de remoção: um revert parcial que os trouxesse
    // de volta passaria em silêncio.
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
    // gray.500 mediu 3,81:1 em surfaceContainer.high e 3,27:1 em .highest.
    const muted = system.token('colors.gray.600') as string
    expect(muted).toMatch(/^#/)
    for (const step of ['white', 'gray.50', 'gray.100', 'gray.200', 'gray.300']) {
      const surface = system.token(`colors.${step}`) as string
      expect(contrast(muted, surface)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps dark muted legible on every tonal surface it can sit on', () => {
    // gray.400 mediu 3,01:1 em .highest: serve como outline com piso de 3:1, e só assim
    // foi checado. Como texto o piso é 4,5.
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
    // O gray do Chakra é Zinc no matiz 286; o do Sator é 150 na luminosidade do Zinc.
    // Verificado por valor: um merge que falhou em silêncio ainda resolve para uma cor.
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
    // A rampa antiga variava 155-160-144 de matiz e tinha passos de 5,3 contra 13,5. Um pode
    // regredir sem o outro, então os dois são verificados.
    const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]
    const ramp = steps.map((s) => system.token(`colors.pasture.${s}`) as string)
    const hues = ramp.map((hex) => oklch(hex).h)
    for (const h of hues) expect(Math.abs(h - 150)).toBeLessThan(1.5)

    const lightnesses = ramp.map((hex) => oklch(hex).L)
    const deltas = lightnesses.slice(1).map((l, i) => lightnesses[i] - l)
    for (const d of deltas) expect(d).toBeGreaterThan(0)
    // Uma razão, não limites absolutos, para um reajuste deliberado passar. Rampa antiga
    // 2,55x, esta abaixo de 1,8x.
    expect(Math.max(...deltas) / Math.min(...deltas)).toBeLessThan(2)
  })

  // brand é uma entidade do domínio (parceiros têm marcas), então brandPlate nomearia
  // só metade do que a placa leva.
  it('names the plate for the artwork it carries, partner or brand', () => {
    expect(system.tokens.getByName('colors.logoPlate')).toBeDefined()
    expect(system.tokens.getByName('colors.onLogoPlate')).toBeDefined()
    expect(system.tokens.getByName('colors.brandPlate')).toBeUndefined()
  })

  // A placa que uma entidade escolhe é propriedade da arte, não do tema de quem vê,
  // então esta resolve para a mesma cor nos dois modos.
  it('holds the dark plate steady across modes', () => {
    expect(system.tokens.getByName('colors.logoPlateDark')).toBeDefined()
    // Um `base` sozinho, sem par _light/_dark, é o que a mantém fixa; todo papel que segue
    // o tema, logoPlate inclusive, tem as duas condições.
    expect(conditionsOf(system.tokens.getByName('colors.logoPlateDark'))).toEqual({
      base: '{colors.gray.900}',
    })
  })

  it('retires the card shadow and keeps the floating ones', () => {
    // Cards mostram profundidade com superfície tonal mais hairline. Um papel de sombra sem
    // consumidor foi como os numéricos sobreviveram.
    expect(system.tokens.getByName('shadows.card')).toBeUndefined()
    for (const role of ['popover', 'dialog', 'drawer']) {
      expect(system.css({ boxShadow: role })).toEqual({ boxShadow: `var(--chakra-shadows-${role})` })
    }
  })

  it('never leaves the backdrop above its own positioner', () => {
    // O zag copia o z-index do content para o backdrop, então um positioner mais baixo fica
    // sob ele e o scrim cai sobre o painel. Igual é o certo; a ordem do DOM decide.
    for (const role of ['drawer', 'dialog'] as const) {
      const base = system.getSlotRecipe(role).base as Record<string, Record<string, unknown>>
      expect(base.positioner.zIndex).toBe(base.content.zIndex)
    }
    // A recipe do próprio Chakra já iguala os slots do drawer, então só verificar o fonte
    // da recipe do Sator pega um zIndex de positioner reintroduzido.
    expect((slotRecipes.drawer.base as Record<string, unknown>).positioner).toBeUndefined()
  })

  // Cada um era uma superfície redesenhada a todo frame do deslize; num Poco X6, o primeiro
  // desenho após o launch é o que fazia a primeira abertura do sheet engasgar.
  it('slides sheets without a blurred scrim or a fade', () => {
    for (const role of ['drawer', 'dialog'] as const) {
      const base = system.getSlotRecipe(role).base as Record<string, Record<string, unknown>>
      expect(base.backdrop.backdropFilter).toBeUndefined()
    }
    const placement = (system.getSlotRecipe('drawer').variants as Record<string, Record<string, Record<string, Record<string, unknown>>>>).placement
    for (const side of ['start', 'end', 'top', 'bottom']) {
      const content = placement[side].content as Record<string, { animationName: unknown }>
      for (const state of ['_open', '_closed']) {
        expect(JSON.stringify(content[state].animationName)).not.toContain('fade')
      }
    }
  })

  it('collapses motion under prefers-reduced-motion without cancelling it', () => {
    // O globalCss só é acessível via getGlobalCss(). Verificado como forma de objeto: uma
    // substring não distingue aninhamento certo de uma query que não casa nada.
    type Css = Record<string, unknown>
    const base = (system.getGlobalCss() as Css)['@layer base'] as Css
    const universal = base['&*, &*::before, &*::after'] as Css
    expect(universal).toBeDefined()
    const reduced = universal['@media (prefers-reduced-motion: reduce)'] as Record<string, string>
    expect(reduced).toBeDefined()
    // 0.01ms em vez de 0s ou animation:none: uma animação cancelada nunca dispara
    // animationend, e o diálogo do Chakra espera por ele para desmontar.
    expect(reduced.animationDuration).toBe('0.01ms !important')
    expect(reduced.transitionDuration).toBe('0.01ms !important')
    expect(reduced.animation).toBeUndefined()
    expect(JSON.stringify(system.getGlobalCss())).not.toContain('"animation":"none"')
  })

  // O navegador dá a seta a <button> e a <label>, e o recipe do Chakra a item de lista: metade dos
  // controles não parecia clicável sob o mouse.
  it('shows the hand over everything clickable', () => {
    for (const name of ['option', 'menuitem', 'checkbox', 'radio']) {
      expect(system.token(`cursor.${name}`)).toBe('pointer')
    }
    type Css = Record<string, Record<string, unknown>>
    const base = (system.getGlobalCss() as Record<string, unknown>)['@layer base'] as Css
    const selectors = Object.entries(base).filter(([, rule]) => rule.cursor === 'pointer').map(([key]) => key.replaceAll('&', ''))
    const matches = (html: string) => {
      const host = document.createElement('div')
      host.innerHTML = html
      return selectors.some((selector) => host.firstElementChild?.matches(selector))
    }
    expect(matches('<button></button>')).toBe(true)
    expect(matches('<label data-scope="segment-group" data-part="item"></label>')).toBe(true)
    expect(matches('<button disabled></button>')).toBe(false)
    expect(matches('<label data-scope="segment-group" data-part="item" data-disabled></label>')).toBe(false)
    expect(matches('<label data-scope="field" data-part="label"></label>')).toBe(false)
  })

  it('guards the landscape notch on the root element', () => {
    const rule = JSON.stringify(system.getGlobalCss())
    expect(rule).toContain('env(safe-area-inset-left)')
    expect(rule).toContain('env(safe-area-inset-right)')
  })

  it('resolves Sator\'s own radius scale', () => {
    expect(system.token('radii.control')).toBe('8px')
    expect(system.token('radii.surface')).toBe('14px')
    // Formas de indicador especificadas pelo M3: 16dp barra/rail, 28dp drawer.
    expect(system.token('radii.indicator')).toBe('16px')
    expect(system.token('radii.indicatorLarge')).toBe('28px')
    expect(system.token('radii.toast')).toBe('22px')
  })

  it('keeps one material under every toast type', () => {
    // A recipe do Chakra preenche success/error/warning sólidos, e é isso que o vidro tem
    // de vencer: a severidade é do glifo.
    const root = (slotRecipes.toast.base as Record<string, Record<string, unknown>>).root
    const typed = root['&[data-type=success], &[data-type=error], &[data-type=warning], &[data-type=info]'] as Record<string, unknown>
    expect(typed).toBeDefined()
    expect(typed.bg).toEqual(root.bg)
    expect(root.backdropFilter).toContain('blur')
  })

  it('tints the light toast material, which white over white cannot show', () => {
    // Um material branco sobre página branca compõe branco, então o blur não revela nada e
    // o banner parece um card sólido, como mostrou um print de celular.
    const root = (slotRecipes.toast.base as Record<string, Record<string, unknown>>).root
    const bg = root.bg as Record<string, string>
    // Literal, não token: `gray.100/70` não resolve dentro de uma recipe e pintaria o banner
    // transparente sem falhar nada aqui.
    expect(bg._light).toMatch(/^rgba\(/)
    expect(bg._light).not.toMatch(/255,\s*255,\s*255/)
  })

  it('leaves Chakra\'s radii resolvable so the migration can be gradual', () => {
    // 32 call sites ainda dizem borderRadius="md". Sobrescrever essa chave em vez de criar
    // nomes novos teria remodelado todos sem diff revisável.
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
    // O fallback importa mais que o normal: a fonte está no precache, mas uma primeira
    // carga a frio pinta antes de ela chegar.
    expect(body).toContain('system-ui')
    expect(system.token('fonts.heading')).toBe(body)
  })

  it('resolves the off-scale weights the type scale needs', () => {
    // 550/620/650 ficam entre as centenas redondas de todo framework. Só renderizam certo
    // numa fonte variável.
    expect(system.token('fontWeights.label')).toBe('550')
    expect(system.token('fontWeights.metric')).toBe('620')
    expect(system.token('fontWeights.section')).toBe('650')
  })

  it('rings focus-visible only, never plain focus', () => {
    // Anel no clique do mouse é a regressão comum, então a ausência de uma regra :focus solta
    // também é verificada.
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
    // CSS fora de layer vence todo layer: um background de body sem layer congelava a página
    // no valor data-boot da carga.
    const style = bootHtml.slice(bootHtml.indexOf('<style>'), bootHtml.indexOf('</style>'))
    expect(style).toContain('@layer boot {')
    const rules = style.slice(style.indexOf('@layer boot {'))
    expect(rules.includes('body {')).toBe(true)
    // Toda regra fica dentro do layer: nada sobra depois que ele fecha.
    expect(rules.trimEnd().endsWith('}')).toBe(true)
  })
})
