import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'
import type { SSEEvent } from '@/features/events'
import { toaster } from '@/components/ui'
import { dictionaries } from '@/i18n'
import { emptyForm } from '@/features/calculator'
import { isComparisonHistory, listHistory, putHistory, subscribeHistory, type CalculationHistoryEntry } from '@/features/history'
import { useSPVCalculator } from './useSpvCalculator'

// Mutado direto para um rerender simples pegar um novo evento SSE, como o provider
// real faria.
const { eventsState, authState } = vi.hoisted(() => ({
  eventsState: { lastEvent: null as SSEEvent | null },
  authState: { brand: { id: 'brand-1', can_sell_brs: false } },
}))

vi.mock('@/features/auth', () => ({ useAuth: () => authState }))

// Envolvido em vez de substituído, para um caso poder fazer uma escrita falhar.
vi.mock('@/features/history/storage/historyStorage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/history/storage/historyStorage')>()
  return { ...actual, putHistory: vi.fn(actual.putHistory) }
})

// Os dois hooks fazem fetch e mexem no IndexedDB, então são stubados; as listas são
// mutáveis para um teste trocar uma sob uma seleção mantida, como faz um sync SSE.
const { cultivarsState, standardsState } = vi.hoisted(() => ({
  cultivarsState: {
    cultivars: [] as { id: string; name: string; is_brs: boolean }[],
  },
  standardsState: {
    standards: [] as { id: string; name: string; pms: Record<string, number> }[],
    brsStandards: [] as { id: string; name: string; pms: Record<string, number> }[],
    brsStandardsLoading: false,
  },
}))

const DEFAULT_CULTIVARS = [
  { id: 'c1', name: 'Marandu', is_brs: false },
  { id: 'c2', name: 'BRS Zuri', is_brs: true },
]
const DEFAULT_STANDARDS = [{ id: 's1', name: 'Podium', pms: { c1: 8 } }]
const DEFAULT_BRS_STANDARDS = [{ id: 'b1', name: 'Ponto Alto', pms: {} }]

vi.mock('@/features/cultivars', () => ({
  useCultivars: () => ({
    cultivars: cultivarsState.cultivars,
    cultivarOptions: [],
  }),
}))
vi.mock('@/features/standards', () => ({
  useStandards: () => ({
    standards: standardsState.standards,
    isLoading: false,
    error: null,
    refetch: () => {},
    brsStandards: standardsState.brsStandards,
    brsStandardsLoading: standardsState.brsStandardsLoading,
    brsStandardsError: null,
  }),
}))
vi.mock('@/features/events', () => ({
  useEvents: () => eventsState,
}))

beforeEach(() => {
  cultivarsState.cultivars = [...DEFAULT_CULTIVARS]
  standardsState.standards = [...DEFAULT_STANDARDS]
  standardsState.brsStandards = [...DEFAULT_BRS_STANDARDS]
  standardsState.brsStandardsLoading = false
})

type Hook = ReturnType<typeof useSPVCalculator>

// A sequência que todo teste precisa para ter uma entrada; pricePerKg é sobrescrevível
// para duas entradas continuarem distinguíveis.
function addEntry(result: { current: Hook }, pricePerKg = '30', areaInput = '') {
  act(() => {
    result.current.setForm({
      ...result.current.form,
      cultivarName: 'Marandu',
      cultivarStandard: 's1',
      plantationMethod: 'throw',
      purityPoint: '99',
      viability: '90',
      germination: '80',
      weightPerHectare: '10',
      pricePerKg,
    })
  })
  act(() => { result.current.calculate() })
  act(() => { result.current.addToComparison(areaInput) })
}

describe('useSPVCalculator comparisons', () => {
  beforeEach(() => sessionStorage.clear())

  it('starts with no comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    expect(result.current.comparisons).toEqual([])
  })

  it('addToComparison snapshots the current result and keeps the form intact', () => {
    const { result } = renderHook(() => useSPVCalculator())

    addEntry(result)

    expect(result.current.comparisons).toHaveLength(1)
    expect(result.current.comparisons[0].cultivarName).toBe('Marandu')
    expect(result.current.comparisons[0].standardName).toBe('Podium')
    // O form sobrevive para o usuário ajustar um campo e adicionar de novo.
    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(result.current.result).toEqual(result.current.comparisons[0].result)
  })

  it('removeComparison removes only the targeted entry', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result, '30')
    addEntry(result, '40')

    const firstId = result.current.comparisons[0].id
    act(() => { result.current.removeComparison(firstId) })

    expect(result.current.comparisons).toHaveLength(1)
    expect(result.current.comparisons.map((c) => c.id)).not.toContain(firstId)
  })

  it('persists comparisons to sessionStorage', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result)

    expect(JSON.parse(sessionStorage.getItem('spv-calculator-comparisons')!)).toHaveLength(1)
  })

  it('addToComparison stamps a typed area onto the entry', () => {
    const { result } = renderHook(() => useSPVCalculator())

    addEntry(result, '30', '12,5')

    expect(result.current.comparisons[0].areaHa).toBe('12,5')
  })

  it('addToComparison does not stamp a junk value when the area is empty', () => {
    const { result } = renderHook(() => useSPVCalculator())

    addEntry(result, '30', '')

    expect(result.current.comparisons[0].areaHa).toBeUndefined()
  })

  it('clearForm empties the form without touching comparisons', () => {
    const { result } = renderHook(() => useSPVCalculator())
    addEntry(result)

    act(() => { result.current.clearForm() })

    expect(result.current.form.cultivarName).toBe('')
    expect(result.current.comparisons).toHaveLength(1)
  })
})

function selectBrsCultivar(result: { current: Hook }) {
  act(() => {
    result.current.setForm({ ...result.current.form, cultivarName: 'BRS Zuri' })
  })
}

describe('useSPVCalculator BRS standards', () => {
  beforeEach(() => {
    sessionStorage.clear()
    eventsState.lastEvent = null
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  it('shows the BRS list for a BRS cultivar when the brand cannot sell BRS', () => {
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standards).toEqual([{ id: 'b1', name: 'Ponto Alto', pms: {} }])
  })

  // O endpoint resolveria para a própria marca, então os padrões dela já são os padrões
  // BRS, e já estão em memória.
  it('shows its own standards for a BRS cultivar when the brand can sell BRS', () => {
    authState.brand = { id: 'brand-1', can_sell_brs: true }
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standards).toEqual([{ id: 's1', name: 'Podium', pms: { c1: 8 } }])
  })

  it('leaves a non-BRS cultivar on its own standards either way', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.setForm({ ...result.current.form, cultivarName: 'Marandu' })
    })

    expect(result.current.standards).toEqual([{ id: 's1', name: 'Podium', pms: { c1: 8 } }])
  })

  // Uma marca licenciada nunca espera nem falha num fetch que não faz.
  it('reports neither loading nor error for a licensed brand', () => {
    authState.brand = { id: 'brand-1', can_sell_brs: true }
    const { result } = renderHook(() => useSPVCalculator())

    selectBrsCultivar(result)

    expect(result.current.standardsLoading).toBe(false)
    expect(result.current.standardsError).toBeNull()
  })
})

// Um sync SSE troca as listas inteiras; uma seleção mantida que não resolvia mais
// deixava o select em branco e um resultado calculado contra um padrão apagado.
describe('useSPVCalculator stale selections', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
    // authState é do módulo, e o describe acima o deixa licenciado.
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  function fillAndCalculate(result: { current: Hook }) {
    act(() => {
      result.current.setForm({
        ...result.current.form,
        cultivarName: 'Marandu',
        cultivarStandard: 's1',
        plantationMethod: 'throw',
        purityPoint: '99',
        viability: '90',
        germination: '80',
        weightPerHectare: '10',
        pricePerKg: '30',
      })
    })
    act(() => { result.current.calculate() })
  }

  it('clears the standard and the result when the standard is deleted upstream', () => {
    const toast = vi.spyOn(toaster, 'create')
    const { result, rerender } = renderHook(() => useSPVCalculator())
    fillAndCalculate(result)
    expect(result.current.result).not.toBeNull()

    standardsState.standards = [{ id: 's2', name: 'Outro', pms: { c1: 8 } }]
    act(() => { rerender() })

    expect(result.current.form.cultivarStandard).toBe('')
    expect(result.current.result).toBeNull()
    // O cultivar ainda resolve, então o usuário só escolhe o padrão de novo.
    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('clears both when the cultivar itself is renamed upstream', () => {
    const { result, rerender } = renderHook(() => useSPVCalculator())
    fillAndCalculate(result)

    cultivarsState.cultivars = [{ id: 'c1', name: 'Marandu II', is_brs: false }]
    act(() => { rerender() })

    expect(result.current.form.cultivarName).toBe('')
    expect(result.current.form.cultivarStandard).toBe('')
    expect(result.current.result).toBeNull()
  })

  it('keeps the typed numbers, which no upstream change invalidates', () => {
    const { result, rerender } = renderHook(() => useSPVCalculator())
    fillAndCalculate(result)

    standardsState.standards = []
    cultivarsState.cultivars = [{ id: 'c1', name: 'Marandu II', is_brs: false }]
    act(() => { rerender() })

    expect(result.current.form.weightPerHectare).toBe('10')
    expect(result.current.form.pricePerKg).toBe('30')
  })

  // As listas estão vazias em todo cold start, e o form é restaurado do sessionStorage
  // antes de elas chegarem. Limpar ali apagaria o trabalho do usuário.
  it('leaves a restored selection alone while the lists are still empty', () => {
    sessionStorage.setItem(
      'spv-calculator-form',
      JSON.stringify({ cultivarName: 'Marandu', cultivarStandard: 's1' }),
    )
    cultivarsState.cultivars = []
    standardsState.standards = []

    const { result } = renderHook(() => useSPVCalculator())

    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(result.current.form.cultivarStandard).toBe('s1')
  })

  // Selecionar um cultivar BRS troca a lista inteira de propósito; quem chama limpa o
  // padrão, e a troca não pode ser lida como exclusão nesse meio-tempo.
  it('stays silent while the BRS list for a newly selected BRS cultivar loads', () => {
    const toast = vi.spyOn(toaster, 'create')
    standardsState.brsStandardsLoading = true
    const { result } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.setForm({
        ...result.current.form,
        cultivarName: 'BRS Zuri',
        cultivarStandard: 'b1',
      })
    })

    expect(result.current.form.cultivarStandard).toBe('b1')
    expect(toast).not.toHaveBeenCalled()
  })
})

// Restaurar, editar e a ficha do cultivar entregam ao calculador um form de outra rota:
// os números vêm dos padrões de hoje, não de um snapshot congelado.
describe('useSPVCalculator loadEntry', () => {
  const loadable = (overrides: Partial<Hook['form']> = {}): Hook['form'] => ({
    ...emptyForm,
    cultivarName: 'Marandu',
    cultivarStandard: 's1',
    plantationMethod: 'throw',
    purityPoint: '99',
    viability: '90',
    germination: '80',
    weightPerHectare: '10',
    pricePerKg: '30',
    ...overrides,
  })

  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  it('recalculates against the current standards', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => { result.current.loadEntry(loadable(), '12') })

    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(result.current.areaInput).toBe('12')
    expect(result.current.result?.pms).toBe('8')
  })

  it('a vanished standard is cleared with the stale toast and no result, without throwing', () => {
    const toast = vi.spyOn(toaster, 'create')
    const { result } = renderHook(() => useSPVCalculator())

    act(() => { result.current.loadEntry(loadable({ cultivarStandard: 'gone' })) })

    expect(result.current.result).toBeNull()
    expect(result.current.form.cultivarStandard).toBe('')
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: dictionaries.pt.calculator.staleStandardToast }),
    )
  })

  it('waits while the BRS standards load, then calculates', () => {
    standardsState.brsStandardsLoading = true
    const { result, rerender } = renderHook(() => useSPVCalculator())

    act(() => {
      result.current.loadEntry(loadable({ cultivarName: 'BRS Zuri', cultivarStandard: 'b1', customPMS: '10' }))
    })
    expect(result.current.result).toBeNull()

    standardsState.brsStandardsLoading = false
    act(() => { rerender() })

    expect(result.current.result?.pms).toBe('10')
  })

  it('waits for the cultivar and standard lists on a cold start, then calculates', () => {
    cultivarsState.cultivars = []
    standardsState.standards = []
    const { result, rerender } = renderHook(() => useSPVCalculator())

    act(() => { result.current.loadEntry(loadable()) })
    expect(result.current.result).toBeNull()

    cultivarsState.cultivars = [...DEFAULT_CULTIVARS]
    standardsState.standards = [...DEFAULT_STANDARDS]
    act(() => { rerender() })

    expect(result.current.form.cultivarName).toBe('Marandu')
    expect(result.current.result?.pms).toBe('8')
  })

  it('an edit made while the lists are still loading drops the pending recalculation', () => {
    cultivarsState.cultivars = []
    standardsState.standards = []
    const { result, rerender } = renderHook(() => useSPVCalculator())

    act(() => { result.current.loadEntry(loadable()) })
    act(() => { result.current.setForm({ ...result.current.form, pricePerKg: '31' }) })

    cultivarsState.cultivars = [...DEFAULT_CULTIVARS]
    standardsState.standards = [...DEFAULT_STANDARDS]
    act(() => { rerender() })

    expect(result.current.form.pricePerKg).toBe('31')
    expect(result.current.result).toBeNull()
  })

  it('leaves no result when the loaded form is not calculable', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => { result.current.loadEntry(loadable({ viability: '' })) })

    expect(result.current.result).toBeNull()
    expect(result.current.form.viability).toBe('')
  })
})

describe('useSPVCalculator selectCultivar', () => {
  beforeEach(() => {
    sessionStorage.clear()
    authState.brand = { id: 'brand-1', can_sell_brs: false }
  })

  it('keeps the other fields and clears the result', () => {
    const { result } = renderHook(() => useSPVCalculator())
    act(() => { result.current.setForm({ ...result.current.form, purityPoint: '99', cultivarName: 'Marandu', cultivarStandard: 's1' }) })

    act(() => { result.current.selectCultivar('Marandu') })

    expect(result.current.form.purityPoint).toBe('99')
    expect(result.current.form.cultivarStandard).toBe('s1')
  })

  it('resets the standard and PMS when the BRS status flips', () => {
    const { result } = renderHook(() => useSPVCalculator())
    act(() => { result.current.setForm({ ...result.current.form, purityPoint: '99', cultivarName: 'Marandu', cultivarStandard: 's1', customPMS: '9' }) })

    act(() => { result.current.selectCultivar('BRS Zuri') })

    expect(result.current.form.cultivarName).toBe('BRS Zuri')
    expect(result.current.form.purityPoint).toBe('99')
    expect(result.current.form.cultivarStandard).toBe('')
    expect(result.current.form.customPMS).toBeNull()
  })
})

describe('useSPVCalculator area', () => {
  beforeEach(() => sessionStorage.clear())

  it('survives a field edit, is persisted, and clears with the form', () => {
    const { result } = renderHook(() => useSPVCalculator())

    act(() => { result.current.setAreaInput('10') })
    act(() => { result.current.setForm({ ...result.current.form, purityPoint: '99' }) })

    expect(result.current.areaInput).toBe('10')
    expect(sessionStorage.getItem('spv-calculator-area')).toBe(JSON.stringify('10'))

    act(() => { result.current.clearForm() })

    expect(result.current.areaInput).toBe('')
    expect(sessionStorage.getItem('spv-calculator-area')).toBeNull()
  })

  it('restores the area after a reload', () => {
    sessionStorage.setItem('spv-calculator-area', JSON.stringify('7,5'))

    const { result } = renderHook(() => useSPVCalculator())

    expect(result.current.areaInput).toBe('7,5')
  })
})

describe('useSPVCalculator target mode', () => {
  beforeEach(() => sessionStorage.clear())

  const targetForm = {
    ...emptyForm,
    cultivarName: 'Marandu',
    cultivarStandard: 's1',
    plantationMethod: 'throw' as const,
    purityPoint: '99',
    viability: '90',
    germination: '80',
    pricePerKg: '30',
    quantityMode: 'target' as const,
    plantTarget: '30',
  }

  it('calculate derives kg/ha, writes it into the form and runs the forward calculation on it', () => {
    const { result } = renderHook(() => useSPVCalculator())
    act(() => { result.current.setForm(targetForm) })

    act(() => { result.current.calculate() })

    // 30 x 10 / (8 g PMS: 125 x .99 x .9 x .8) = 3.367, arredondado a 0.1.
    expect(result.current.form.weightPerHectare).toBe('3,4')
    expect(result.current.result?.investmentPerHectare).toBe('102')
    expect(Number(result.current.result?.establishedPlantsPerM2)).toBeGreaterThanOrEqual(30)
  })

  it('reads a cached form without the new fields as kg/ha mode', () => {
    const { quantityMode, plantTarget, ...cached } = targetForm
    void quantityMode
    void plantTarget
    sessionStorage.setItem('spv-calculator-form', JSON.stringify(cached))

    const { result } = renderHook(() => useSPVCalculator())

    expect(result.current.form.quantityMode).toBe('weight')
    expect(result.current.form.plantTarget).toBe('')
    expect(result.current.form.purityPoint).toBe('99')
  })
})

// O histórico é gravado depois que o resultado está na tela, e em ordem; cada caso espera
// a notificação da escrita que causou em vez de sondar o store.
describe('useSPVCalculator history', () => {
  let brandCounter = 0

  const filled = (overrides: Partial<Hook['form']> = {}): Hook['form'] => ({
    ...emptyForm,
    cultivarName: 'Marandu',
    cultivarStandard: 's1',
    plantationMethod: 'throw',
    purityPoint: '99',
    viability: '90',
    germination: '80',
    weightPerHectare: '10',
    pricePerKg: '30',
    ...overrides,
  })

  // Uma escrita sobrando de um describe anterior cai em 'brand-1', nunca nestas leituras.
  beforeEach(() => {
    sessionStorage.clear()
    vi.restoreAllMocks()
    vi.mocked(putHistory).mockClear()
    brandCounter += 1
    authState.brand = { id: `history-brand-${brandCounter}`, can_sell_brs: false }
  })

  // Atrelado ao put desta marca: uma escrita sobrando de um describe anterior também notifica,
  // e no runner mais lento do CI resolvia a espera antes da escrita deste caso.
  const nextWrite = () => {
    const from = vi.mocked(putHistory).mock.calls.length
    return new Promise<void>((resolve) => {
      const off = subscribeHistory(() => {
        const mock = vi.mocked(putHistory).mock
        const index = mock.calls.findIndex((call, i) => i >= from && call[0].sessionBrandId === authState.brand.id)
        if (index === -1) return
        off()
        void (mock.results[index].value as Promise<void>).then(() => resolve())
      })
    })
  }

  async function calculateWith(result: { current: Hook }, form: Hook['form']) {
    act(() => { result.current.setForm(form) })
    const written = nextWrite()
    act(() => { result.current.calculate() })
    await written
  }

  const stored = async () =>
    (await listHistory(authState.brand.id)).filter((candidate): candidate is CalculationHistoryEntry => !isComparisonHistory(candidate))

  it('two Calculates with an edit in between give one entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())

    await calculateWith(result, filled())
    await calculateWith(result, filled({ pricePerKg: '31' }))

    const entries = await stored()
    expect(entries).toHaveLength(1)
    expect(entries[0].form.pricePerKg).toBe('31')
    expect(entries[0]).toMatchObject({ cultivarName: 'Marandu', standardName: 'Podium' })
  })

  it('a Calculate whose form equals an earlier unfrozen entry moves it instead of duplicating', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    act(() => { result.current.clearForm() })
    await calculateWith(result, filled({ pricePerKg: '40' }))
    act(() => { result.current.clearForm() })

    await calculateWith(result, filled())

    const entries = await stored()
    expect(entries).toHaveLength(2)
    // No mínimo, não estritamente: duas escritas no mesmo milissegundo têm o mesmo timestamp.
    const moved = entries.find((entry) => entry.form.pricePerKg === '30')!
    const other = entries.find((entry) => entry.form.pricePerKg === '40')!
    expect(moved.at).toBeGreaterThanOrEqual(other.at)
  })

  it('Calculate after clearForm starts a new entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    act(() => { result.current.clearForm() })

    await calculateWith(result, filled({ pricePerKg: '40' }))

    expect(await stored()).toHaveLength(2)
  })

  it("Calculate after an 'added' comparison starts a new entry", async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    let outcome = ''
    act(() => { outcome = result.current.addToComparison() })
    expect(outcome).toBe('added')

    await calculateWith(result, filled({ pricePerKg: '40' }))

    expect(await stored()).toHaveLength(2)
  })

  it('Calculate after a load starts a new entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    act(() => { result.current.loadEntry(filled({ pricePerKg: '35' })) })

    await calculateWith(result, filled({ pricePerKg: '40' }))

    expect(await stored()).toHaveLength(2)
  })

  it('a delivered PDF freezes the entry with client and farm, and the next Calculate starts a new entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())

    const frozen = nextWrite()
    act(() => { result.current.freezeHistory({ clientName: 'João', farmName: 'Boa Vista' }) })
    await frozen
    await calculateWith(result, filled())

    const entries = await stored()
    expect(entries).toHaveLength(2)
    const record = entries.find((entry) => entry.frozenAt)
    expect(record).toMatchObject({ clientName: 'João', farmName: 'Boa Vista', form: { pricePerKg: '30' } })
    expect(entries.find((entry) => !entry.frozenAt)?.clientName).toBeUndefined()
  })

  it('freezing without a session entry still records the delivered calculation', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    act(() => { result.current.loadEntry(filled()) })
    expect(result.current.result).not.toBeNull()

    const frozen = nextWrite()
    act(() => { result.current.freezeHistory({ clientName: 'Ana', farmName: '' }) })
    await frozen

    const [entry] = await stored()
    expect(entry).toMatchObject({ clientName: 'Ana', form: { pricePerKg: '30' } })
    expect(entry.farmName).toBeUndefined()
  })

  it("a PDF delivered after an 'added' comparison freezes the calculation's own entry", async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    act(() => { result.current.addToComparison() })

    const frozen = nextWrite()
    act(() => { result.current.freezeHistory({ clientName: 'Ana', farmName: '' }) })
    await frozen

    const entries = await stored()
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ clientName: 'Ana', form: { pricePerKg: '30' } })
    expect(entries[0].frozenAt).toBeDefined()
  })

  it('a pinned session entry is left as pinned, and the delivery becomes its own frozen entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    const [entry] = await stored()
    await putHistory({ ...entry, pinned: true })

    act(() => { result.current.setAreaInput('12,5') })
    const frozen = nextWrite()
    act(() => { result.current.freezeHistory({ clientName: 'João', farmName: 'Boa Vista' }) })
    await frozen

    const entries = await stored()
    expect(entries).toHaveLength(2)
    const pinned = entries.find((candidate) => candidate.pinned)
    expect(pinned?.id).toBe(entry.id)
    expect(pinned?.areaHa).toBeUndefined()
    expect(pinned?.clientName).toBeUndefined()
    expect(entries.find((candidate) => candidate.frozenAt)).toMatchObject({ clientName: 'João', areaHa: '12,5' })
  })

  it('an area typed after Calculate is stored on the entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())

    const patched = nextWrite()
    act(() => { result.current.setAreaInput('12,5') })
    await patched

    expect((await stored())[0].areaHa).toBe('12,5')
  })

  // Cada tecla custava duas transações readwrite num celular já ocupado desenhando;
  // só o valor assentado vale uma.
  it('typing an area writes the history once, after the typing settles', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())
    vi.mocked(putHistory).mockClear()

    for (const typed of ['1', '12', '12,', '12,5']) {
      act(() => { result.current.setAreaInput(typed) })
    }
    await new Promise((resolve) => setTimeout(resolve, 900))

    expect(putHistory).toHaveBeenCalledTimes(1)
    expect((await stored())[0].areaHa).toBe('12,5')
  })

  it('an area typed just before the calculation is cleared still reaches its entry', async () => {
    const { result } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())

    act(() => { result.current.setAreaInput('9') })
    act(() => { result.current.clearForm() })
    await new Promise((resolve) => setTimeout(resolve, 900))

    expect((await stored())[0].areaHa).toBe('9')
  })

  it('an area typed just before the field unmounts is still stored', async () => {
    const { result, unmount } = renderHook(() => useSPVCalculator())
    await calculateWith(result, filled())

    const patched = nextWrite()
    act(() => { result.current.setAreaInput('7,5') })
    unmount()
    await patched

    expect((await stored())[0].areaHa).toBe('7,5')
  })

  it('a failing IndexedDB write warns and leaves the result on screen', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(putHistory).mockRejectedValueOnce(new Error('quota exceeded'))
    const { result } = renderHook(() => useSPVCalculator())
    act(() => { result.current.setForm(filled()) })

    act(() => { result.current.calculate() })

    expect(result.current.result).not.toBeNull()
    await waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining('[history]'), expect.any(Error)))
    expect(result.current.result).not.toBeNull()
  })

  it('keeps no history without a signed-in brand', async () => {
    authState.brand = undefined as never
    const { result } = renderHook(() => useSPVCalculator())
    act(() => { result.current.setForm(filled()) })

    act(() => { result.current.calculate() })

    expect(result.current.result).not.toBeNull()
    // A escrita é assíncrona, então um Calculate logado depois dela é o controle: se o
    // primeiro tivesse gravado, a contagem seria dois quando este chegar.
    authState.brand = { id: `history-brand-${brandCounter}`, can_sell_brs: false }
    const signedIn = renderHook(() => useSPVCalculator())
    await calculateWith(signedIn.result, filled())
    expect(putHistory).toHaveBeenCalledTimes(1)
  })
})
