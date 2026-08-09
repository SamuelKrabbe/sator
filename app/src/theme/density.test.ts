import { describe, it, expect } from 'vitest'
import { density } from './density'

describe('app density', () => {
  it('meets the WCAG target-size floor on every interactive size', () => {
    expect(parseInt(density.control, 10)).toBeGreaterThanOrEqual(44)
    expect(parseInt(density.touch, 10)).toBeGreaterThanOrEqual(44)
  })

  it('uses the mobile-first row height and gutter', () => {
    expect(density.row).toBe('56px')
    expect(density.gutter).toBe(4)
  })
})
