import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { stampSync, readDataAge, clearSyncStamps, servedAt } from './syncStamps'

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

  describe('servedAt', () => {
    const HOUR = 3_600_000
    const withDate = (value?: string) => new Response(null, value ? { headers: { Date: value } } : undefined)

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-10-20T12:00:00Z'))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it("reads the response's Date header", () => {
      const twelveHoursAgo = new Date(Date.now() - 12 * HOUR)
      expect(servedAt(withDate(twelveHoursAgo.toUTCString()))).toBe(twelveHoursAgo.getTime())
    })

    it('falls back to now when the header is absent or unreadable', () => {
      expect(servedAt(withDate())).toBe(Date.now())
      expect(servedAt(withDate('not a date'))).toBe(Date.now())
    })

    // A device clock behind the server's would otherwise stamp the future.
    it('never answers later than now', () => {
      expect(servedAt(withDate(new Date(Date.now() + HOUR).toUTCString()))).toBe(Date.now())
    })
  })
})
