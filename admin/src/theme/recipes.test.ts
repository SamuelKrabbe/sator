import { describe, it, expect } from 'vitest'
import { system } from './index'

type Styles = Record<string, unknown>

describe('admin radio', () => {
  // Chakra's default is a filled `solid` disc in the gray palette, which paints a
  // near-white circle on a dark dialog and reads as a toggle, not a choice.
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
  // Chakra pins the close button to the corner; app/ moved it inline and admin/ stayed behind.
  it('keeps the close button inline after the content', () => {
    const recipe = system.getSlotRecipe('toast')
    const closeTrigger = (recipe.base as Record<string, Styles>).closeTrigger
    expect(closeTrigger.position).toBe('static')
    expect(closeTrigger.flexShrink).toBe(0)
    expect(closeTrigger.alignSelf).toBe('center')
  })
})

describe('admin dialog', () => {
  // Chakra's default `top` placement aligns the positioner to flex-start, and a variant
  // beats the recipe base, so every desktop dialog sat at the top of the window.
  it('centres on desktop and keeps phones top-aligned', () => {
    const recipe = system.getSlotRecipe('dialog')
    const placement = recipe.defaultVariants?.placement as string
    const variants = recipe.variants as Record<string, Record<string, Record<string, Styles>>>
    expect(variants.placement[placement].positioner.alignItems).toEqual({ base: 'flex-start', sm: 'center' })
  })
})
