import { beforeEach, describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { HistoryEntry } from '../types'
import { rememberClient, listClients } from './clientStorage'
import { subscribeHistory } from './historyEvents'
import {
  HISTORY_MAX,
  HISTORY_PINNED_MAX,
  RETENTION_MS,
  clearLocalHistory,
  deleteHistory,
  listHistory,
  putHistory,
} from './historyStorage'

declare const __APP_NAME__: string

const DAY = 86_400_000
const NOW = Date.UTC(2026, 9, 18, 12)

function entry(id: string, overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id,
    sessionBrandId: 'brand-1',
    at: NOW,
    cultivarName: 'Marandu',
    standardName: 'Podium',
    form: emptyForm,
    result: {
      pureAndViableSeedsPerM2: '100',
      pureAndViableSeedsPerLinearM: '10',
      establishedPlantsPerM2: '80',
      establishedPlantsPerLinearM: '8',
      investmentPerHectare: '375',
      pms: '25',
    },
    ...overrides,
  }
}

async function deleteDatabase(name: string) {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    // The cached connection closes itself on versionchange, so a block means it did not.
    req.onblocked = () => reject(new Error('delete blocked'))
  })
}

const LOCAL_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_local`
const MAIN_NAME = `${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}_db`

beforeEach(async () => {
  await deleteDatabase(LOCAL_NAME)
})

describe('listHistory', () => {
  it('returns newest first', async () => {
    await putHistory(entry('old', { at: NOW - 1000 }))
    await putHistory(entry('new', { at: NOW }))
    expect((await listHistory('brand-1', NOW)).map((e) => e.id)).toEqual(['new', 'old'])
  })

  it('keeps the newest 30', async () => {
    for (let i = 0; i < HISTORY_MAX + 5; i++) await putHistory(entry(`e${i}`, { at: NOW - i * 1000 }))

    const kept = await listHistory('brand-1', NOW)

    expect(kept).toHaveLength(HISTORY_MAX)
    expect(kept[0].id).toBe('e0')
    // Deleted, not only hidden: a second read finds the same thirty.
    expect(await listHistory('brand-1', NOW)).toHaveLength(HISTORY_MAX)
    await putHistory(entry('e-newest', { at: NOW + 1 }))
    expect(await listHistory('brand-1', NOW + 1)).toHaveLength(HISTORY_MAX)
  })

  it('drops entries older than 90 days on read and deletes them', async () => {
    await putHistory(entry('fresh', { at: NOW - 89 * DAY }))
    await putHistory(entry('stale', { at: NOW - RETENTION_MS - 1 }))

    expect((await listHistory('brand-1', NOW)).map((e) => e.id)).toEqual(['fresh'])
    // A later read with an earlier clock would resurrect a row that was merely hidden.
    expect((await listHistory('brand-1', NOW - 200 * DAY)).map((e) => e.id)).toEqual(['fresh'])
  })

  it("treats another brand's rows as a miss and deletes them", async () => {
    await putHistory(entry('mine'))
    await putHistory(entry('theirs', { sessionBrandId: 'brand-2' }))

    expect((await listHistory('brand-1', NOW)).map((e) => e.id)).toEqual(['mine'])
    expect(await listHistory('brand-2', NOW)).toEqual([])
  })

  it('passes stored forms through normalizeForm', async () => {
    const legacyForm = { ...emptyForm } as Partial<typeof emptyForm>
    delete legacyForm.quantityMode
    delete legacyForm.plantTarget
    await putHistory(entry('legacy', { form: legacyForm as typeof emptyForm }))

    const [read] = await listHistory('brand-1', NOW)

    expect(read.form.quantityMode).toBe('weight')
    expect(read.form.plantTarget).toBe('')
  })
})

describe('pinned entries', () => {
  it('survive the 90-day prune and the 30-newest cap', async () => {
    await putHistory(entry('pinned-old', { at: NOW - 200 * DAY, pinned: true }))
    for (let i = 0; i < HISTORY_MAX + 3; i++) await putHistory(entry(`e${i}`, { at: NOW - i * 1000 }))

    const kept = await listHistory('brand-1', NOW)

    expect(kept).toHaveLength(HISTORY_MAX + 1)
    expect(kept.some((e) => e.id === 'pinned-old')).toBe(true)
  })

  it("are still deleted when they belong to another brand", async () => {
    await putHistory(entry('theirs', { sessionBrandId: 'brand-2', pinned: true }))

    expect(await listHistory('brand-1', NOW)).toEqual([])
    expect(await listHistory('brand-2', NOW)).toEqual([])
  })

  it('cap at ten', () => {
    expect(HISTORY_PINNED_MAX).toBe(10)
  })
})

describe('writes', () => {
  it('delete removes one entry', async () => {
    await putHistory(entry('a'))
    await putHistory(entry('b'))
    await deleteHistory('a')
    expect((await listHistory('brand-1', NOW)).map((e) => e.id)).toEqual(['b'])
  })

  it('notify subscribers on put, delete and clear', async () => {
    let calls = 0
    const off = subscribeHistory(() => { calls += 1 })
    await putHistory(entry('a'))
    await deleteHistory('a')
    await clearLocalHistory()
    off()
    expect(calls).toBe(3)
  })

  it('a read does not notify, or a listener that reloads would loop', async () => {
    let calls = 0
    const off = subscribeHistory(() => { calls += 1 })
    await listHistory('brand-1', NOW)
    off()
    expect(calls).toBe(0)
  })
})

describe('clearLocalHistory', () => {
  it('empties both stores', async () => {
    await putHistory(entry('a'))
    await rememberClient('brand-1', 'João', 'Fazenda Boa', NOW)

    await clearLocalHistory()

    expect(await listHistory('brand-1', NOW)).toEqual([])
    expect(await listClients('brand-1', NOW)).toEqual([])
  })
})

describe('the local database', () => {
  it("never opens or upgrades the app's main database", async () => {
    await deleteDatabase(MAIN_NAME).catch(() => {})
    await putHistory(entry('a'))
    await rememberClient('brand-1', 'João', 'Fazenda Boa', NOW)
    await listHistory('brand-1', NOW)
    await clearLocalHistory()

    const names = (await indexedDB.databases()).map((db) => db.name)

    expect(names).toContain(LOCAL_NAME)
    expect(names).not.toContain(MAIN_NAME)
  })
})
