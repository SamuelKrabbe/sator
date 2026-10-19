import { describe, expect, it } from 'vitest'
import { CHANGELOG } from './changelog'

describe('CHANGELOG', () => {
  it('has an entry, newest first', () => {
    expect(CHANGELOG.length).toBeGreaterThan(0)
    const dates = CHANGELOG.map((entry) => entry.date)
    expect(dates).toEqual([...dates].sort().reverse())
  })

  it('gives every entry a unique id and a calendar date', () => {
    const ids = CHANGELOG.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const entry of CHANGELOG) expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('tells every language the same number of things, at most eight, each one short', () => {
    for (const entry of CHANGELOG) {
      const counts = [entry.items.pt.length, entry.items.en.length, entry.items.es.length]
      expect(new Set(counts).size, entry.id).toBe(1)
      expect(counts[0], entry.id).toBeGreaterThan(0)
      expect(counts[0], entry.id).toBeLessThanOrEqual(8)
      for (const item of [...entry.items.pt, ...entry.items.en, ...entry.items.es]) {
        expect(item.length, item).toBeLessThanOrEqual(120)
        expect(item, item).not.toMatch(/\d+\.\d+\.\d+/)
      }
    }
  })

  it('does not advertise the record kept of a delivery', () => {
    const text = CHANGELOG.flatMap((entry) => Object.values(entry.items).flat()).join(' ').toLowerCase()
    expect(text).not.toMatch(/negocia|relat[óo]rio|report|informe|registr/)
  })
})
