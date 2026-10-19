import { describe, expect, it } from 'vitest'
import { shouldDismissSwipe } from './swipe'

describe('shouldDismissSwipe', () => {
  const width = 300

  it('dismisses once the row has moved 40% of its width, either way', () => {
    expect(shouldDismissSwipe({ offset: 120, velocity: 0, width })).toBe(true)
    expect(shouldDismissSwipe({ offset: -121, velocity: 0, width })).toBe(true)
  })

  it('keeps a row that was dragged less and released slowly', () => {
    expect(shouldDismissSwipe({ offset: 119, velocity: 0, width })).toBe(false)
    expect(shouldDismissSwipe({ offset: -60, velocity: -100, width })).toBe(false)
  })

  it('dismisses a fast flick in the direction of travel after a short distance', () => {
    expect(shouldDismissSwipe({ offset: 60, velocity: 900, width })).toBe(true)
    expect(shouldDismissSwipe({ offset: -60, velocity: -900, width })).toBe(true)
  })

  it('ignores a flick against the drag and a flick that barely moved', () => {
    expect(shouldDismissSwipe({ offset: 60, velocity: -900, width })).toBe(false)
    expect(shouldDismissSwipe({ offset: 10, velocity: 900, width })).toBe(false)
  })

  it('never dismisses a row with no measured width', () => {
    expect(shouldDismissSwipe({ offset: 500, velocity: 900, width: 0 })).toBe(false)
  })
})
