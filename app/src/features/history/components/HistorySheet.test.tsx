import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { toaster } from '@/components/ui'
import { AuthContext } from '@/features/auth/context/AuthContext'
import { emptyForm } from '@/features/calculator/utils/formState'
import type { AuthBrandResponse } from '@/features/partners'
import { shareOrCopyText } from '@/lib/share'
import { act, render, screen, userEvent, waitFor, within } from '@/test/utils'
import { listClients, rememberClient } from '../storage/clientStorage'
import { listHistory, putHistory } from '../storage/historyStorage'
import type { CalculationHistoryEntry, ComparisonHistoryEntry, HistoryEntry } from '../types'
import { HistorySheet } from './HistorySheet'

// Deslizar e recolher são animação; aqui se testa a remoção em si.
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  useReducedMotion: () => true,
}))

const { recordNegotiation } = vi.hoisted(() => ({ recordNegotiation: vi.fn() }))
vi.mock('@/features/negotiations/hooks/useRecordNegotiation', () => ({ useRecordNegotiation: () => recordNegotiation }))

vi.mock('@/lib/share', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/share')>()),
  shareOrCopyText: vi.fn(async () => null),
}))

// O diálogo tem suíte própria; aqui só importa o que a sheet repassa a ele.
type StubProps = Record<string, unknown> & { reshare: { onDone: () => void } }
const resharing = vi.hoisted(() => ({ props: null as null | StubProps }))
vi.mock('@/features/calculator/components/GeneratePDFDialog', () => ({
  GeneratePdfDialog: (props: StubProps) => {
    resharing.props = props
    return <button onClick={props.reshare.onDone}>stub reshare done</button>
  },
}))

const resharingComparison = vi.hoisted(() => ({ props: null as null | StubProps }))
vi.mock('@/features/calculator/components/ComparisonPdfDialog', () => ({
  ComparisonPdfDialog: (props: StubProps) => {
    resharingComparison.props = props
    return <button onClick={props.reshare.onDone}>stub comparison reshare done</button>
  },
}))

let brandCounter = 0
let brandId = ''
let create: MockInstance<typeof toaster.create>
const onOpenChange = vi.fn()

const authValue = () => ({
  brand: { id: brandId } as AuthBrandResponse,
  partner: null,
  isAuthenticated: true,
  isLoading: false,
  setBrand: () => {},
  handleLogout: () => {},
})

const today = (hours: number, minutes: number) => {
  const date = new Date()
  date.setHours(hours, minutes, 0, 0)
  return date.getTime()
}

const DAY = 86_400_000
// Meio-dia local, para subtrair dias inteiros sempre cair no dia de calendário certo.
const noon = (daysAgo: number) => {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  return date.getTime() - daysAgo * DAY
}

function entry(id: string, overrides: Partial<CalculationHistoryEntry> = {}): CalculationHistoryEntry {
  return {
    id,
    sessionBrandId: brandId,
    at: today(14, 5),
    cultivarName: 'Marandu',
    standardName: 'Podium',
    form: { ...emptyForm, cultivarName: 'Marandu', plantationMethod: 'throw', cultivarStandard: 's1', weightPerHectare: '4,2' },
    result: {
      pureAndViableSeedsPerM2: '312',
      pureAndViableSeedsPerLinearM: '40',
      establishedPlantsPerM2: '90',
      establishedPlantsPerLinearM: '12',
      investmentPerHectare: '375',
      pms: '8',
    },
    ...overrides,
  }
}

function comparison(id: string, overrides: Partial<ComparisonHistoryEntry> = {}): ComparisonHistoryEntry {
  const base = entry('base')
  const side = (sideId: string, cultivarName: string, standardName: string, weight: string) => ({
    id: sideId,
    addedAt: 1,
    cultivarName,
    standardName,
    form: { ...base.form, cultivarName, weightPerHectare: weight },
    result: base.result,
  })
  return {
    id,
    sessionBrandId: brandId,
    at: today(14, 5),
    kind: 'comparison',
    frozenAt: today(14, 5),
    clientName: 'João Silva',
    farmName: 'Boa Vista',
    entries: [side('a', 'Marandu', 'Podium', '4,2'), side('b', 'Mombaça', 'Revestida', '5')],
    ...overrides,
  }
}

const seed = async (...entries: HistoryEntry[]) => {
  for (const item of entries) await putHistory(item)
}

// Seis cultivares distintas, o bastante para a busca aparecer.
const seedMany = (count: number, overrides: (index: number) => Partial<CalculationHistoryEntry> = () => ({})) =>
  seed(...Array.from({ length: count }, (_, i) => entry(`m${i}`, { cultivarName: `Cultivar ${i}`, at: noon(0) - i * 60_000, ...overrides(i) })))

function Probe() {
  const location = useLocation()
  return <output aria-label="location">{JSON.stringify({ path: location.pathname, state: location.state })}</output>
}

function renderSheet() {
  return render(
    <MemoryRouter initialEntries={['/?history=1']}>
      <AuthContext.Provider value={authValue()}>
        <HistorySheet open onOpenChange={onOpenChange} />
        <Probe />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const rowOf = async (name: RegExp | string) => {
  const button = await screen.findByRole('button', { name })
  return button.closest('li') as HTMLElement
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, name: RegExp | string) {
  // Um menu ainda fechando engole o toque no próximo gatilho; o runner do CI é lento o bastante para isso.
  await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())
  const row = await rowOf(name)
  await user.click(within(row).getByRole('button', { name: 'Mais ações' }))
  return screen.findByRole('menu')
}

// O título da sheet também é heading; só os grupos de dia e de fixados estão em teste.
const groupHeadings = () =>
  screen.getAllByRole('heading').map((heading) => heading.textContent).filter((text) => text !== 'Histórico')

const snackbars = () => create.mock.calls.map(([options]) => options)
const lastSnackbar = () => snackbars().at(-1)!

beforeEach(() => {
  brandCounter += 1
  brandId = `history-sheet-brand-${brandCounter}`
  resharing.props = null
  resharingComparison.props = null
  onOpenChange.mockClear()
  vi.mocked(shareOrCopyText).mockClear()
  recordNegotiation.mockClear()
  create = vi.spyOn(toaster, 'create')
  create.mockClear()
})

describe('HistorySheet rows', () => {
  it('shows cultivar and standard, the result line and the time of the day', async () => {
    await seed(entry('a'))
    renderSheet()

    const row = await rowOf(/Marandu · Podium/)

    expect(within(row).getByText('Marandu · Podium')).toBeInTheDocument()
    expect(within(row).getByText('312 SPV/m² · 4,2 kg/ha')).toBeInTheDocument()
    expect(within(row).getByText('14:05')).toBeInTheDocument()
    expect(within(row).getByText('M')).toBeInTheDocument()
  })

  it('names the whole row for a screen reader: cultivar, standard, result and time', async () => {
    await seed(entry('a'))
    renderSheet()

    expect(
      await screen.findByRole('button', { name: 'Marandu · Podium, 312 SPV/m² · 4,2 kg/ha, 14:05' }),
    ).toBeInTheDocument()
  })

  it('a delivered PDF shows the PDF avatar and the client with the farm', async () => {
    await seed(entry('a', { frozenAt: today(14, 6), clientName: 'João Silva', farmName: 'Boa Vista' }))
    renderSheet()

    const row = await rowOf(/Marandu/)

    expect(within(row).getByText('João Silva — Boa Vista')).toBeInTheDocument()
    expect(row.querySelector('[data-leading="pdf"]')).not.toBeNull()
    expect(within(row).queryByText('M')).not.toBeInTheDocument()
  })

  it('carries exactly one control besides the row itself: the overflow menu', async () => {
    await seed(entry('a', { frozenAt: today(14, 6), clientName: 'João Silva' }))
    renderSheet()

    const row = await rowOf(/Marandu/)

    expect(within(row).getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      expect.stringContaining('Marandu'),
      'Mais ações',
    ])
  })

  it('groups the days under headings, today first', async () => {
    await seed(entry('a', { at: noon(0) }), entry('b', { cultivarName: 'Piatã', at: noon(1) }))
    renderSheet()

    await screen.findByRole('button', { name: /Marandu/ })

    expect(groupHeadings()).toEqual(['Hoje', 'Ontem'])
  })
})

describe('HistorySheet empty state', () => {
  it('explains itself and leaves nothing to clear, search or filter', async () => {
    renderSheet()

    expect(await screen.findByText('Nenhum cálculo ainda')).toBeInTheDocument()
    expect(screen.getByText('Seus cálculos aparecem aqui. O histórico fica salvo só neste aparelho.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Limpar histórico' })).toBeDisabled()
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })
})

describe('HistorySheet search and filter', () => {
  it('stays out of the way under six entries', async () => {
    await seedMany(5)
    renderSheet()

    await screen.findByRole('button', { name: /Cultivar 0/ })

    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('appears from six entries and finds one by its client', async () => {
    const user = userEvent.setup()
    await seedMany(6, (i) => (i === 3 ? { frozenAt: noon(0), clientName: 'João Silva', farmName: 'Boa Vista' } : {}))
    renderSheet()

    await user.type(await screen.findByRole('searchbox', { name: 'Buscar no histórico' }), 'joao')

    expect(await screen.findByRole('button', { name: /Cultivar 3/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cultivar 0/ })).not.toBeInTheDocument()
  })

  it('says so when nothing matches', async () => {
    const user = userEvent.setup()
    await seedMany(6)
    renderSheet()

    await user.type(await screen.findByRole('searchbox'), 'zzz')

    expect(await screen.findByText('Nada encontrado para “zzz”')).toBeInTheDocument()
  })

  it('offers the "Com PDF" chip only when an entry has a PDF', async () => {
    await seedMany(6)
    renderSheet()
    await screen.findByRole('searchbox')

    expect(screen.queryByRole('button', { name: 'Com PDF' })).not.toBeInTheDocument()
  })

  it('"Com PDF" narrows to delivered entries and combines with the search', async () => {
    const user = userEvent.setup()
    await seedMany(6, (i) => (i < 2 ? { frozenAt: noon(0), clientName: i === 0 ? 'Ana' : 'Bia' } : {}))
    renderSheet()

    const chip = await screen.findByRole('button', { name: 'Com PDF' })
    expect(chip).toHaveAttribute('aria-pressed', 'false')
    await user.click(chip)

    expect(chip).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /Cultivar 0/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Cultivar 1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cultivar 2/ })).not.toBeInTheDocument()

    await user.type(screen.getByRole('searchbox'), 'bia')

    expect(await screen.findByRole('button', { name: /Cultivar 1/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cultivar 0/ })).not.toBeInTheDocument()
  })
})

describe('HistorySheet restore', () => {
  it('opens the calculator with the stored form and area, replacing the sheet', async () => {
    const user = userEvent.setup()
    const stored = entry('a', { areaHa: '12' })
    await seed(stored)
    renderSheet()

    await user.click(await screen.findByRole('button', { name: /Marandu/ }))

    await waitFor(() => {
      const { path, state } = JSON.parse(screen.getByLabelText('location').textContent!)
      expect(path).toBe('/')
      expect(state.calculatorLoad).toEqual({ kind: 'restore', historyId: 'a', form: stored.form, areaHa: '12' })
    })
  })
})

describe('HistorySheet overflow menu', () => {
  it('offers share, pin and remove for a calculation', async () => {
    const user = userEvent.setup()
    await seed(entry('a'))
    renderSheet()

    const menu = await openMenu(user, /Marandu/)

    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Compartilhar resumo',
      'Fixar',
      'Remover',
    ])
  })

  it('adds "Reenviar PDF" first for a delivered entry, and "Desafixar" for a pinned one', async () => {
    const user = userEvent.setup()
    await seed(entry('a', { frozenAt: today(14, 6), clientName: 'João Silva', pinned: true }))
    renderSheet()

    const menu = await openMenu(user, /Marandu/)

    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Reenviar PDF',
      'Compartilhar resumo',
      'Desafixar',
      'Remover',
    ])
  })

  it('"Compartilhar resumo" shares the stored values, not today\'s', async () => {
    const user = userEvent.setup()
    await seed(entry('a', { areaHa: '10', standardName: 'Podium' }))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu/)).getByRole('menuitem', { name: 'Compartilhar resumo' }))

    expect(shareOrCopyText).toHaveBeenCalledOnce()
    const [text] = vi.mocked(shareOrCopyText).mock.calls[0]
    expect(text).toContain('Marandu')
    expect(text).toContain('Podium')
    expect(text).toContain('312')
    expect(text).toContain('10')
  })

  it('records a copied summary as a negotiation, with the stored area', async () => {
    vi.mocked(shareOrCopyText).mockResolvedValueOnce('copied')
    const user = userEvent.setup()
    await seed(entry('a', { areaHa: '10', standardName: 'Podium' }))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu/)).getByRole('menuitem', { name: 'Compartilhar resumo' }))

    await vi.waitFor(() => expect(recordNegotiation).toHaveBeenCalledOnce())
    expect(recordNegotiation).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'calculation',
      format: 'summary',
      delivery: 'copied',
      entries: [expect.objectContaining({ standardName: 'Podium', areaHa: 10 })],
    }))
  })

  it('"Reenviar PDF" rebuilds from the stored entry and writes no history', async () => {
    // A sheet aberta bloqueia eventos de ponteiro em tudo fora dela, inclusive no stub.
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const stored = entry('a', {
      areaHa: '10',
      frozenAt: today(14, 6),
      clientName: 'João Silva',
      farmName: 'Boa Vista',
    })
    await seed(stored)
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu/)).getByRole('menuitem', { name: 'Reenviar PDF' }))

    // Sem portal como o diálogo real, então a sheet aberta já o escondeu.
    await screen.findByRole('button', { name: 'stub reshare done', hidden: true })
    expect(resharing.props).toMatchObject({
      spvResult: stored.result,
      spvFormState: stored.form,
      standards: [{ id: 's1', name: 'Podium', pms: {} }],
      reshare: { clientData: { clientName: 'João Silva', farmName: 'Boa Vista' } },
    })
    expect((resharing.props!.spvAreaResult as { areaHa: number }).areaHa).toBe(10)
    expect(resharing.props!.onPdfDelivered).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'stub reshare done', hidden: true }))

    await waitFor(() => expect(screen.queryByRole('button', { name: 'stub reshare done', hidden: true })).not.toBeInTheDocument())
    expect(await listHistory(brandId)).toEqual([expect.objectContaining({ id: 'a', frozenAt: stored.frozenAt })])
  })
})

describe('HistorySheet remove', () => {
  it('removes with an undo snackbar, and undo puts the entry back', async () => {
    const user = userEvent.setup()
    await seed(entry('a'))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu/)).getByRole('menuitem', { name: 'Remover' }))

    await waitFor(() => expect(screen.queryByRole('button', { name: /Marandu/ })).not.toBeInTheDocument())
    expect(await listHistory(brandId)).toEqual([])
    expect(lastSnackbar()).toEqual(
      expect.objectContaining({ title: 'Cálculo removido', action: expect.objectContaining({ label: 'Desfazer' }) }),
    )

    act(() => lastSnackbar().action!.onClick())

    expect(await screen.findByRole('button', { name: /Marandu/ })).toBeInTheDocument()
    expect(await listHistory(brandId)).toEqual([expect.objectContaining({ id: 'a' })])
  })
})

describe('HistorySheet pins', () => {
  it('pinning moves the row under "Fixados", out of its day, and says so without an action', async () => {
    const user = userEvent.setup()
    await seed(entry('a', { at: noon(0) }), entry('b', { cultivarName: 'Piatã', at: noon(0) - 1000 }))
    renderSheet()

    await user.click(within(await openMenu(user, /Piatã/)).getByRole('menuitem', { name: 'Fixar' }))

    const pinnedHeading = await screen.findByRole('heading', { name: 'Fixados' })
    await waitFor(() => expect(pinnedHeading.parentElement!.textContent).toContain('Piatã'))
    expect(groupHeadings()).toEqual(['Fixados', 'Hoje'])
    expect(screen.getAllByRole('button', { name: /Piatã/ })).toHaveLength(1)
    expect(lastSnackbar()).toEqual(expect.objectContaining({ title: 'Cálculo fixado' }))
    expect(lastSnackbar().action).toBeUndefined()
    expect(await listHistory(brandId)).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'b', pinned: true })]),
    )
  })

  it('unpinning offers undo', async () => {
    const user = userEvent.setup()
    await seed(entry('a', { pinned: true }))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu/)).getByRole('menuitem', { name: 'Desafixar' }))

    await waitFor(async () => expect((await listHistory(brandId))[0].pinned).toBeFalsy())
    expect(lastSnackbar()).toEqual(
      expect.objectContaining({ title: 'Cálculo desafixado', action: expect.objectContaining({ label: 'Desfazer' }) }),
    )

    act(() => lastSnackbar().action!.onClick())

    await waitFor(async () => expect((await listHistory(brandId))[0].pinned).toBe(true))
  })

  it('refuses the eleventh pin with a short message and changes nothing', async () => {
    const user = userEvent.setup()
    await seed(
      ...Array.from({ length: 10 }, (_, i) => entry(`p${i}`, { cultivarName: `Fixado ${i}`, pinned: true, at: noon(2) - i * 1000 })),
      entry('extra', { cultivarName: 'Extra', at: noon(0) }),
    )
    renderSheet()

    await user.click(within(await openMenu(user, /Extra/)).getByRole('menuitem', { name: 'Fixar' }))

    await waitFor(() => expect(lastSnackbar()).toEqual(expect.objectContaining({ title: 'Você pode fixar até 10 cálculos' })))
    const stored = await listHistory(brandId)
    expect(stored.find((item) => item.id === 'extra')?.pinned).toBeFalsy()
    expect(stored.filter((item) => item.pinned)).toHaveLength(10)
  })
})

describe('HistorySheet clear', () => {
  it('asks once, and cancel keeps everything', async () => {
    const user = userEvent.setup()
    await seed(entry('a'))
    renderSheet()

    await screen.findByRole('button', { name: /Marandu/ })
    await user.click(screen.getByRole('button', { name: 'Limpar histórico' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText('Apagar todo o histórico deste aparelho?')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(await listHistory(brandId)).toHaveLength(1)
  })

  it('confirming wipes the history and the remembered clients', async () => {
    const user = userEvent.setup()
    await seed(entry('a', { pinned: true }))
    await rememberClient(brandId, 'João Silva', 'Boa Vista')
    renderSheet()

    await screen.findByRole('button', { name: /Marandu/ })
    await user.click(screen.getByRole('button', { name: 'Limpar histórico' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Apagar' }))

    expect(await screen.findByText('Nenhum cálculo ainda')).toBeInTheDocument()
    expect(await listHistory(brandId)).toEqual([])
    expect(await listClients(brandId)).toEqual([])
  })

  // O desfazer dele devolveria uma linha a um histórico que o vendedor acabou de apagar.
  it('confirming takes down a pending undo snackbar', async () => {
    const user = userEvent.setup()
    const dismiss = vi.spyOn(toaster, 'dismiss')
    await seed(entry('a'), entry('b', { cultivarName: 'Piatã' }))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu/)).getByRole('menuitem', { name: 'Remover' }))
    await waitFor(() => expect(lastSnackbar()).toEqual(expect.objectContaining({ title: 'Cálculo removido' })))
    const undoId = create.mock.results.at(-1)!.value
    await user.click(screen.getByRole('button', { name: 'Limpar histórico' }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Apagar' }))

    expect(dismiss).toHaveBeenCalledWith(undoId)
  })
})

describe('HistorySheet comparisons', () => {
  it('reads "A × B" with the PDF avatar, the word for the kind and the client', async () => {
    await seed(comparison('c'))
    renderSheet()

    const row = await rowOf(/Marandu × Mombaça/)

    expect(within(row).getByText('Marandu × Mombaça')).toBeInTheDocument()
    expect(within(row).getByText('Comparação')).toBeInTheDocument()
    expect(within(row).getByText('João Silva — Boa Vista')).toBeInTheDocument()
    expect(within(row).getByText('14:05')).toBeInTheDocument()
    expect(row.querySelector('[data-leading="pdf"]')).not.toBeNull()
  })

  it('opens the comparison on tap, replacing the sheet', async () => {
    const user = userEvent.setup()
    const stored = comparison('c')
    await seed(stored)
    renderSheet()

    await user.click(await screen.findByRole('button', { name: /Marandu × Mombaça/ }))

    await waitFor(() => {
      const { path, state } = JSON.parse(screen.getByLabelText('location').textContent!)
      expect(path).toBe('/comparison')
      expect(state.comparisonLoad.entries.map((side: { id: string }) => side.id)).toEqual(['a', 'b'])
    })
  })

  it('offers the calculation row\'s four actions', async () => {
    const user = userEvent.setup()
    await seed(comparison('c'))
    renderSheet()

    const menu = await openMenu(user, /Marandu × Mombaça/)

    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Reenviar PDF',
      'Compartilhar resumo',
      'Fixar',
      'Remover',
    ])
  })

  it('"Compartilhar resumo" shares the stored comparison, not today\'s', async () => {
    const user = userEvent.setup()
    await seed(comparison('c'))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu × Mombaça/)).getByRole('menuitem', { name: 'Compartilhar resumo' }))

    expect(shareOrCopyText).toHaveBeenCalledOnce()
    const [text] = vi.mocked(shareOrCopyText).mock.calls[0]
    expect(text).toContain('Marandu Podium')
    expect(text).toContain('Mombaça Revestida')
  })

  it('"Reenviar PDF" rebuilds from the stored pair and writes no history', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const stored = comparison('c')
    await seed(stored)
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu × Mombaça/)).getByRole('menuitem', { name: 'Reenviar PDF' }))

    await screen.findByRole('button', { name: 'stub comparison reshare done', hidden: true })
    expect(resharing.props).toBeNull()
    expect(resharingComparison.props).toMatchObject({
      entries: stored.entries,
      reshare: { clientData: { clientName: 'João Silva', farmName: 'Boa Vista' } },
    })
    expect(resharingComparison.props!.onPdfDelivered).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'stub comparison reshare done', hidden: true }))

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'stub comparison reshare done', hidden: true })).not.toBeInTheDocument(),
    )
    expect(await listHistory(brandId)).toEqual([expect.objectContaining({ id: 'c', frozenAt: stored.frozenAt })])
  })

  it('pins, unpins and removes like any other row, naming it a comparison', async () => {
    const user = userEvent.setup()
    await seed(comparison('c'))
    renderSheet()

    await user.click(within(await openMenu(user, /Marandu × Mombaça/)).getByRole('menuitem', { name: 'Fixar' }))
    await waitFor(async () => expect((await listHistory(brandId))[0].pinned).toBe(true))
    expect(lastSnackbar()).toEqual(expect.objectContaining({ title: 'Comparação fixada' }))

    await user.click(within(await openMenu(user, /Marandu × Mombaça/)).getByRole('menuitem', { name: 'Desafixar' }))
    await waitFor(() => expect(lastSnackbar()).toEqual(expect.objectContaining({ title: 'Comparação desafixada' })))
    await waitFor(async () => expect((await listHistory(brandId))[0].pinned).toBeFalsy())

    await user.click(within(await openMenu(user, /Marandu × Mombaça/)).getByRole('menuitem', { name: 'Remover' }))
    await waitFor(async () => expect(await listHistory(brandId)).toEqual([]))
    expect(lastSnackbar()).toEqual(expect.objectContaining({ title: 'Comparação removida' }))
  })

  it('is found by the second cultivar and by the client, and sits under "Com PDF"', async () => {
    const user = userEvent.setup()
    await seedMany(5)
    await seed(comparison('c'))
    renderSheet()

    const search = await screen.findByRole('searchbox')
    await user.type(search, 'mombaca')
    expect(await screen.findByRole('button', { name: /Marandu × Mombaça/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cultivar 0/ })).not.toBeInTheDocument()

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Com PDF' }))

    expect(screen.getByRole('button', { name: /Marandu × Mombaça/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cultivar 0/ })).not.toBeInTheDocument()
  })
})
