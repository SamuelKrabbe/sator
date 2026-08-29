import { describe, it, expect } from 'vitest'
import { density } from './density'

describe('admin density', () => {
  it('is denser than app/ on every axis', () => {
    expect(density.control).toBe('36px')
    expect(density.row).toBe('40px')
    expect(density.gutter).toBe(6)
    expect(density.touch).toBe('32px')
  })
})
