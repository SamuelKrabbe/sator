import { describe, it, expect } from 'vitest'
import { system } from './index'

type Styles = Record<string, unknown>

describe('admin radio', () => {
  // O padrão do Chakra é um disco `solid` preenchido na paleta gray, que pinta um círculo quase
  // branco num diálogo escuro e se lê como toggle, não escolha.
  it('draws an M3 ring with a primary dot, never a filled disc', () => {
    const recipe = system.getSlotRecipe('radioGroup')
    expect(recipe.defaultVariants?.variant).toBe('outline')

    const variants = recipe.variants as Record<string, Record<string, Record<string, Styles>>>
    const control = variants.variant.outline.itemControl
    expect(control.borderWidth).toBe('2px')
    expect(control.borderColor).toBe('outline')

    const checked = control._checked as Styles
    expect(checked.borderColor).toBe('primary')
    expect(checked.color).toBe('primary')
    expect(checked.bg).toBeUndefined()
  })
})

describe('admin toast', () => {
  // O Chakra prende o botão de fechar no canto; o app/ o pôs em linha e o admin/ ficou para trás.
  it('keeps the close button inline after the content', () => {
    const recipe = system.getSlotRecipe('toast')
    const closeTrigger = (recipe.base as Record<string, Styles>).closeTrigger
    expect(closeTrigger.position).toBe('static')
    expect(closeTrigger.flexShrink).toBe(0)
    expect(closeTrigger.alignSelf).toBe('center')
  })
})

describe('admin dialog', () => {
  // O placement `top` padrão do Chakra alinha o positioner em flex-start, e uma variante vence o
  // base da recipe, então todo diálogo de desktop ficava no topo da janela.
  it('centres on desktop and keeps phones top-aligned', () => {
    const recipe = system.getSlotRecipe('dialog')
    const placement = recipe.defaultVariants?.placement as string
    const variants = recipe.variants as Record<string, Record<string, Record<string, Styles>>>
    expect(variants.placement[placement].positioner.alignItems).toEqual({ base: 'flex-start', sm: 'center' })
  })
})
