import { describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { CalculationHistoryEntry, HistoryEntry } from '../types'
import { planHistoryWrite } from './historySession'

const form = { ...emptyForm, cultivarName: 'Marandu', pricePerKg: '30' }
const other = { ...form, pricePerKg: '40' }

function entry(id: string, overrides: Partial<CalculationHistoryEntry> = {}): CalculationHistoryEntry {
  return {
    id,
    sessionBrandId: 'brand-1',
    at: 1,
    cultivarName: 'Marandu',
    standardName: '',
    form,
    result: {} as CalculationHistoryEntry['result'],
    ...overrides,
  }
}

const comparison = (id: string): HistoryEntry => ({
  id,
  sessionBrandId: 'brand-1',
  at: 1,
  kind: 'comparison',
  frozenAt: 1,
  entries: [
    { id: 'a', addedAt: 1, cultivarName: 'Marandu', standardName: '', form, result: {} as CalculationHistoryEntry['result'] },
    { id: 'b', addedAt: 1, cultivarName: 'Mombaça', standardName: '', form, result: {} as CalculationHistoryEntry['result'] },
  ],
})

describe('planHistoryWrite', () => {
  it('ignores a comparison, even when it is the session entry', () => {
    expect(planHistoryWrite([comparison('c')], 'c', form)).toEqual({ kind: 'create' })
  })

  it('moves an unfrozen entry whose form is equal', () => {
    expect(planHistoryWrite([entry('a')], null, form)).toEqual({ kind: 'move', id: 'a' })
  })

  it('does not match a frozen entry, even for an equal form', () => {
    expect(planHistoryWrite([entry('a', { frozenAt: 5 })], null, form)).toEqual({ kind: 'create' })
  })

  it('does not match a pinned entry, so the pinned record never changes', () => {
    expect(planHistoryWrite([entry('a', { pinned: true })], null, form)).toEqual({ kind: 'create' })
  })

  it('updates the session entry when it exists and is unfrozen', () => {
    expect(planHistoryWrite([entry('a', { form: other })], 'a', form)).toEqual({ kind: 'update', id: 'a' })
  })

  it('starts a new entry when the session entry is frozen', () => {
    expect(planHistoryWrite([entry('a', { form: other, frozenAt: 5 })], 'a', form)).toEqual({ kind: 'create' })
  })

  it('starts a new entry when the session entry is pinned', () => {
    expect(planHistoryWrite([entry('a', { form: other, pinned: true })], 'a', form)).toEqual({ kind: 'create' })
  })

  it('starts a new entry when the session entry has since been removed', () => {
    expect(planHistoryWrite([entry('b', { form: other })], 'gone', form)).toEqual({ kind: 'create' })
  })

  it('prefers the equal entry over the session entry', () => {
    const plan = planHistoryWrite([entry('a', { form: other }), entry('b')], 'a', form)
    expect(plan).toEqual({ kind: 'move', id: 'b' })
  })
})
