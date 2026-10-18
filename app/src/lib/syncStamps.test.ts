import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { stampSync, readDataAge, clearSyncStamps } from './syncStamps'

describe('syncStamps', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('readDataAge returns the older stamp', () => {
    stampSync('cultivars', 'b1', 2000)
    stampSync('standards', 'b1', 1000)
    expect(readDataAge('b1')).toBe(1000)
  })

  it('returns null until both kinds have synced', () => {
    stampSync('cultivars', 'b1', 2000)
    expect(readDataAge('b1')).toBeNull()
  })

  it("returns null for another brand's stamps", () => {
    stampSync('cultivars', 'b1', 2000)
    stampSync('standards', 'b1', 1000)
    expect(readDataAge('b2')).toBeNull()
  })

  it("does not carry a previous brand's stamp into the next brand's age", () => {
    stampSync('cultivars', 'b1', 2000)
    stampSync('standards', 'b2', 3000)
    expect(readDataAge('b2')).toBeNull()
  })

  it('clearSyncStamps empties it', () => {
    stampSync('cultivars', 'b1', 2000)
    stampSync('standards', 'b1', 1000)
    clearSyncStamps()
    expect(readDataAge('b1')).toBeNull()
  })

  it('a throwing localStorage warns and returns null', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readDataAge('b1')).toBeNull()
    expect(() => stampSync('cultivars', 'b1')).not.toThrow()
    expect(() => clearSyncStamps()).not.toThrow()
    expect(warn).toHaveBeenCalled()
  })
})
