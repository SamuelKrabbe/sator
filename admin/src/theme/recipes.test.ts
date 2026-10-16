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
