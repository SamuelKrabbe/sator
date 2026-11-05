import { beforeEach, describe, expect, it } from 'vitest'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { ComparisonEntry } from '@/features/calculator/types/comparison'
import type { CalculationHistoryEntry, ComparisonHistoryEntry } from '../types'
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

function entry(id: string, overrides: Partial<CalculationHistoryEntry> = {}): CalculationHistoryEntry {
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

const RESULT = entry('x').result

function side(id: string, cultivarName: string, form = emptyForm): ComparisonEntry {
  return { id, addedAt: NOW, cultivarName, standardName: 'Podium', form, result: RESULT }
}

function comparison(id: string, overrides: Partial<ComparisonHistoryEntry> = {}): ComparisonHistoryEntry {
  return {
    id,
    sessionBrandId: 'brand-1',
    at: NOW,
    kind: 'comparison',
    frozenAt: NOW,
    entries: [side('a', 'Marandu'), side('b', 'Mombaça')],
    ...overrides,
  }
}

async function deleteDatabase(name: string) {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(name)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
    // A conexão em cache se fecha no versionchange, então um bloqueio significa que não fechou.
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
    // Apagadas, não só ocultas: uma segunda leitura encontra as mesmas trinta.
    expect(await listHistory('brand-1', NOW)).toHaveLength(HISTORY_MAX)
    await putHistory(entry('e-newest', { at: NOW + 1 }))
    expect(await listHistory('brand-1', NOW + 1)).toHaveLength(HISTORY_MAX)
  })

  it('drops entries older than 90 days on read and deletes them', async () => {
    await putHistory(entry('fresh', { at: NOW - 89 * DAY }))
    await putHistory(entry('stale', { at: NOW - RETENTION_MS - 1 }))

    expect((await listHistory('brand-1', NOW)).map((e) => e.id)).toEqual(['fresh'])
    // Uma leitura posterior com relógio anterior ressuscitaria uma linha apenas oculta.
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

    const [read] = (await listHistory('brand-1', NOW)) as CalculationHistoryEntry[]

    expect(read.form.quantityMode).toBe('weight')
    expect(read.form.plantTarget).toBe('')
  })
})

describe('comparison rows', () => {
  it('round-trip with both forms normalised', async () => {
    const legacyForm = { ...emptyForm } as Partial<typeof emptyForm>
    delete legacyForm.quantityMode
    delete legacyForm.plantTarget
    await putHistory(
      comparison('c', { entries: [side('a', 'Marandu', legacyForm as typeof emptyForm), side('b', 'Mombaça', legacyForm as typeof emptyForm)] }),
    )

    const [read] = await listHistory('brand-1', NOW)

    expect(read).toMatchObject({ id: 'c', kind: 'comparison' })
    const { entries } = read as ComparisonHistoryEntry
    expect(entries.map((item) => item.cultivarName)).toEqual(['Marandu', 'Mombaça'])
    expect(entries.map((item) => item.form.quantityMode)).toEqual(['weight', 'weight'])
    expect(entries.map((item) => item.form.plantTarget)).toEqual(['', ''])
  })

  it.each([
    ['one side', { entries: [side('a', 'Marandu')] }],
    ['three sides', { entries: [side('a', 'A'), side('b', 'B'), side('c', 'C')] }],
    ['no entries', { entries: undefined }],
    ['a side without a form', { entries: [side('a', 'A'), { ...side('b', 'B'), form: null }] }],
    ['a side without a result', { entries: [side('a', 'A'), { ...side('b', 'B'), result: undefined }] }],
    ['a null side', { entries: [side('a', 'A'), null] }],
  ])('a malformed row (%s) is left out and deleted', async (_name, broken) => {
    await putHistory(comparison('bad', broken as unknown as Partial<ComparisonHistoryEntry>))
    await putHistory(entry('ok'))

    expect((await listHistory('brand-1', NOW)).map((e) => e.id)).toEqual(['ok'])
    // Apagada, não só oculta: uma linha fixada ilegível sobreviveria a todo limite.
    expect((await listHistory('brand-1', NOW - 200 * DAY)).map((e) => e.id)).toEqual(['ok'])
  })

  it('a pinned malformed row is deleted too', async () => {
    await putHistory(comparison('bad', { pinned: true, entries: undefined } as unknown as Partial<ComparisonHistoryEntry>))

    expect(await listHistory('brand-1', NOW)).toEqual([])
    expect(await listHistory('brand-1', NOW - 200 * DAY)).toEqual([])
  })

  it('count toward the 30 cap with calculations', async () => {
    for (let i = 0; i < 20; i++) await putHistory(entry(`e${i}`, { at: NOW - i * 1000 }))
    for (let i = 0; i < 20; i++) await putHistory(comparison(`c${i}`, { at: NOW - 500 - i * 1000 }))

    const kept = await listHistory('brand-1', NOW)

    expect(kept).toHaveLength(HISTORY_MAX)
    expect(kept.filter((e) => e.kind === 'comparison')).toHaveLength(15)
  })

  it('are exempt from the cap and the prune when pinned', async () => {
    await putHistory(comparison('pinned-old', { at: NOW - 200 * DAY, pinned: true }))
    for (let i = 0; i < HISTORY_MAX + 2; i++) await putHistory(entry(`e${i}`, { at: NOW - i * 1000 }))

    const kept = await listHistory('brand-1', NOW)

    expect(kept).toHaveLength(HISTORY_MAX + 1)
    expect(kept.some((e) => e.id === 'pinned-old')).toBe(true)
  })

  it('leave a row without a kind reading as a calculation', async () => {
    await putHistory(entry('old'))
    await putHistory(comparison('c', { at: NOW - 1 }))

    const [first, second] = await listHistory('brand-1', NOW)

    expect(first.kind).toBeUndefined()
    expect(first).toMatchObject({ id: 'old', cultivarName: 'Marandu' })
    expect(second.kind).toBe('comparison')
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
