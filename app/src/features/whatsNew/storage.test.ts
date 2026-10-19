import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  NEW_FEATURE_TTL_MS,
  isFeatureNew,
  isUnseen,
  markFeatureShown,
  markFeatureUsed,
  settleFirstRun,
  subscribeWhatsNew,
  writeSeen,
} from './storage'
import { CHANGELOG } from './changelog'

const newest = CHANGELOG[0].id
const acceptLegal = () => localStorage.setItem('legalAcceptance', JSON.stringify({ version: 'old', acceptedAt: '2026-01-01' }))

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('settleFirstRun', () => {
  it('marks the newest entry and every feature as seen for a seller who has never accepted the terms', () => {
    settleFirstRun()

    expect(isUnseen(newest)).toBe(false)
    expect(isFeatureNew('history')).toBe(false)
    expect(isFeatureNew('plantTarget')).toBe(false)
  })

  it('leaves a seller who predates the changelog with the entry unseen and the features new', () => {
    acceptLegal()
    settleFirstRun()

    expect(isUnseen(newest)).toBe(true)
    expect(isFeatureNew('history')).toBe(true)
    expect(isFeatureNew('plantTarget')).toBe(true)
  })

  it('does nothing once the changelog has been seen, whatever else is stored', () => {
    writeSeen('2026-01')
    settleFirstRun()

    expect(localStorage.getItem('whatsNewSeen')).toBe('2026-01')
    expect(localStorage.getItem('newFeatures')).toBeNull()
  })

  it('reports a storage failure and does not throw', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })

    expect(() => settleFirstRun()).not.toThrow()
    expect(warn).toHaveBeenCalled()
  })
})

describe('isUnseen', () => {
  it('is true until the newest id is written, and true again for a newer one', () => {
    expect(isUnseen(newest)).toBe(true)
    writeSeen(newest)
    expect(isUnseen(newest)).toBe(false)
    expect(isUnseen('9999-12')).toBe(true)
  })

  it('shows no badge, and says why, when storage throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })

    expect(isUnseen(newest)).toBe(false)
    expect(warn).toHaveBeenCalled()
  })

  it('tells subscribers when the seen id is written', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeWhatsNew(listener)
    writeSeen(newest)
    unsubscribe()
    writeSeen(newest)

    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('isFeatureNew', () => {
  const day = 24 * 60 * 60 * 1000

  it('is new for a feature nobody has recorded, until it is used', () => {
    expect(isFeatureNew('history')).toBe(true)
    markFeatureShown('history', 1_000)
    expect(isFeatureNew('history', 1_000 + day)).toBe(true)
    markFeatureUsed('history', 1_000 + day)
    expect(isFeatureNew('history', 1_000 + day)).toBe(false)
  })

  it('stops after 30 days from when it was first shown, not from the last render', () => {
    markFeatureShown('plantTarget', 1_000)
    markFeatureShown('plantTarget', 1_000 + 20 * day)

    expect(isFeatureNew('plantTarget', 1_000 + NEW_FEATURE_TTL_MS - 1)).toBe(true)
    expect(isFeatureNew('plantTarget', 1_000 + NEW_FEATURE_TTL_MS)).toBe(false)
  })

  it('keeps one feature used without touching the other', () => {
    markFeatureUsed('history')

    expect(isFeatureNew('history')).toBe(false)
    expect(isFeatureNew('plantTarget')).toBe(true)
  })

  it('survives a corrupt record by treating the feature as unrecorded', () => {
    localStorage.setItem('newFeatures', '{nope')
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(isFeatureNew('history')).toBe(true)
    markFeatureUsed('history')
    expect(isFeatureNew('history')).toBe(false)
  })

  it('is not new, and says why, when storage throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })

    expect(isFeatureNew('history')).toBe(false)
    expect(warn).toHaveBeenCalled()
  })

  it('reports a failed write instead of swallowing it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })

    expect(() => markFeatureUsed('history')).not.toThrow()
    expect(warn).toHaveBeenCalled()
  })
})
