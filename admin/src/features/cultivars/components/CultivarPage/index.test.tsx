import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen, waitFor, userEvent, within } from '@/test/utils'
import { PageHeaderProvider } from '@/components/layout/PageHeaderContext'
import { EventsContext } from '@/features/events'
import { dictionaries, lookup } from '@/i18n'
import {
  CultivarsProvider,
  cacheCultivarDetails,
  todayISO,
  deleteCachedCultivarDetails,
  type CultivarDetailsResponse,
  type CultivarResponse,
  type CultivarWithDetailsResponse,
} from '@/features/cultivars'
import { ApiError } from '@/lib/api'
import { CultivarPage } from './index'

const { getByIDMock, updateMock, createMock, listMock, deleteMock, readMock, saveBlobMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  getByIDMock: vi.fn(),
  updateMock: vi.fn(),
  createMock: vi.fn(),
  deleteMock: vi.fn(),
  readMock: vi.fn(),
  saveBlobMock: vi.fn(),
}))

vi.mock('@/utils/download', () => ({ saveBlob: saveBlobMock }))

vi.mock('@/features/auth', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAuth: () => ({ isAuthenticated: true }),
}))

vi.mock('@/features/cultivars/api', () => ({
  getCultivarsWithDetails: listMock,
  getCultivarSpecies: vi.fn().mockResolvedValue([]),
  getCultivarWithDetailsByID: getByIDMock,
  updateCultivarDetails: updateMock,
  createCultivarDetails: createMock,
  createCultivar: vi.fn(),
  updateCultivar: vi.fn(),
  deleteCultivar: deleteMock,
  deleteCultivarDetails: vi.fn(),
  readPastoCerto: readMock,
}))

const pt = dictionaries.pt
const editDetails = lookup(pt, 'cultivarPage.editDetails')
const saveLabel = lookup(pt, 'common.save')
const fitCard = lookup(pt, 'cultivarPage.fitCard')
const cattleCard = lookup(pt, 'cultivarPage.cattleCard')
const drought = lookup(pt, 'cultivarsDetails.droughtTolerance')
const dmYield = lookup(pt, 'cultivarsDetails.dmYield')
const minOf = (label: string) => `${label}, ${lookup(pt, 'cultivarsDetails.minPlaceholder')}`
const maxOf = (label: string) => `${label}, ${lookup(pt, 'cultivarsDetails.maxPlaceholder')}`

function cultivar(id: string, name: string, extra: Partial<CultivarResponse> = {}): CultivarResponse {
  return {
    id, name, created_by: 'u', updated_by: 'u', created_at: '', updated_at: '',
    is_brs: false, species: null, species_genus: null, species_label: null, ...extra,
  }
}

function details(id: string, cultivarId: string, extra: Partial<CultivarDetailsResponse> = {}): CultivarDetailsResponse {
  return { id, cultivar_id: cultivarId, ...extra }
}

function served(c: CultivarResponse, d: CultivarDetailsResponse | null): CultivarWithDetailsResponse {
  return { ...c, details: d }
}

const A = cultivar('cult-a', 'Zuri', { is_brs: true, species: 'Megathyrsus maximus', species_genus: 'Panicum' })

function renderAt(path: string) {
  return render(
    <EventsContext.Provider value={{ lastEvent: null, error: null }}>
      <CultivarsProvider>
        <PageHeaderProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/cultivars" element={<p>list</p>} />
              <Route path="/cultivars/:id" element={<CultivarPage />} />
            </Routes>
          </MemoryRouter>
        </PageHeaderProvider>
      </CultivarsProvider>
    </EventsContext.Provider>,
  )
}

function cardNamed(name: string) {
  return screen.getByRole('region', { name })
}

beforeEach(async () => {
  vi.clearAllMocks()
  listMock.mockResolvedValue([served(A, null)])
  await deleteCachedCultivarDetails()
})


// O setup responde false a toda media query; o preenchimento do Pasto Certo só renderiza em `lg`.
function atDesktop() {
  return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addListener: () => { },
    removeListener: () => { },
    addEventListener: () => { },
    removeEventListener: () => { },
    dispatchEvent: () => false,
  }))
}

async function openDetails(user: ReturnType<typeof userEvent.setup>) {
  const button = await screen.findByRole('button', { name: editDetails })
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
  return screen.findByRole('dialog', { name: editDetails })
}

describe('CultivarPage', () => {
  it('heads with the name, BRS and the trade genus, and shows values with their units', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, {
      uses: ['pastejo', 'feno'],
      drought_tolerance: 5,
      dm_yield_t_ha_year: { lower: '8', upper: '20' },
      sources: [
        { type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/zuri', checked_on: '2026-10-20' },
        { type: 'unipasto', title: 'Ficha técnica', url: null, checked_on: '2025-03-01' },
      ],
    })))

    renderAt(`/cultivars/${A.id}`)

    expect(await screen.findByRole('heading', { name: 'Zuri' })).toBeInTheDocument()
    expect(screen.getByText('BRS')).toBeInTheDocument()
    expect(screen.getByText('Megathyrsus maximus')).toBeInTheDocument()
    expect(await within(cardNamed(fitCard)).findByText(lookup(pt, 'cultivarsDetails.scale5'))).toBeInTheDocument()
    expect(within(cardNamed(cattleCard)).getByText('8–20')).toBeInTheDocument()
    expect(within(cardNamed(cattleCard)).getByText(lookup(pt, 'cultivarsDetails.unitDmYield'), { exact: false })).toBeInTheDocument()
    expect(screen.getByText('Pastejo, Feno')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Pasto Certo/ })).toHaveAttribute('href', 'https://www.pastocerto.com/details/zuri')
    expect(screen.getByText('20/10/2026')).toBeInTheDocument()
  })

  it('lists every source in the order it was ranked, a link only where it has one', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, {
      sources: [
        { type: 'unipasto', title: 'Ficha técnica', url: null, checked_on: '2025-03-01' },
        { type: 'embrapa', title: null, url: 'https://example.com/b', checked_on: null },
      ],
    })))

    renderAt(`/cultivars/${A.id}`)

    expect(await screen.findByRole('heading', { name: 'Zuri' })).toBeInTheDocument()
    const card = await screen.findByRole('region', { name: lookup(pt, 'cultivarPage.sourceCard') })
    const labels = (await within(card).findAllByText(/^(Embrapa|Unipasto|Outra)$/)).map((el) => el.textContent)
    expect(labels).toEqual(['Unipasto', 'Embrapa'])
    expect(within(card).getByText('Ficha técnica')).toBeInTheDocument()
    expect(within(card).getByText('01/03/2025')).toBeInTheDocument()
    expect(within(card).getAllByRole('link')).toHaveLength(1)
    expect(within(card).getByRole('link', { name: lookup(pt, 'cultivarPage.openSource') })).toHaveAttribute('href', 'https://example.com/b')
  })

  it('shows a dash for a record with no sources, including one cached before sources existed', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { drought_tolerance: 4 })))

    renderAt(`/cultivars/${A.id}`)

    // O que mostra "sem fonte" tem de ser o registro servido, não a primeira pintura vazia da lista.
    expect(await screen.findByText(lookup(pt, 'cultivarsDetails.scale4'))).toBeInTheDocument()
    const card = screen.getByRole('region', { name: lookup(pt, 'cultivarPage.sourceCard') })
    expect(within(card).getByText('—')).toBeInTheDocument()
    expect(within(card).queryByRole('link')).not.toBeInTheDocument()
  })

  it('says the cultivar is gone for an unknown id, with a way back', async () => {
    renderAt('/cultivars/missing')

    expect(await screen.findByText(lookup(pt, 'cultivarPage.notFoundTitle'))).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: lookup(pt, 'cultivarPage.backToList') }))
    expect(await screen.findByText('list')).toBeInTheDocument()
  })

  it('saves the whole record from the dialog, fields left blank as null', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { uses: ['pastejo'], cold_tolerance: 3 })))
    updateMock.mockResolvedValue(details('d-a', A.id, { cold_tolerance: 3, drought_tolerance: 5 }))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const dialog = await openDetails(user)
    await user.click(within(within(dialog).getByRole('group', { name: drought })).getByRole('button', { name: 'Alta' }))
    await user.type(within(dialog).getByLabelText(minOf(dmYield)), '8,5')
    await user.type(within(dialog).getByLabelText(maxOf(dmYield)), '20')
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({
      cold_tolerance: 3,
      drought_tolerance: 5,
      dm_yield_t_ha_year: { lower: '8.5', upper: '20' },
      shade_tolerance: null,
      sowing_depth_cm: null,
      sources: [],
    }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  describe('sources in the dialog', () => {
    const first = { type: 'embrapa', title: 'Primeira', url: 'https://example.com/a', checked_on: '2026-10-01' } as const
    const second = { type: 'unipasto', title: 'Segunda', url: null, checked_on: null } as const
    const move = (n: number, dir: 'Up' | 'Down') => lookup(pt, dir === 'Up' ? 'cultivarsDetails.moveSourceUp' : 'cultivarsDetails.moveSourceDown').replace('{{n}}', String(n))
    const remove = (n: number) => lookup(pt, 'cultivarsDetails.removeSource').replace('{{n}}', String(n))
    const entryName = (n: number) => lookup(pt, 'cultivarsDetails.sourceEntry').replace('{{n}}', String(n))
    const addLabel = lookup(pt, 'cultivarsDetails.addSource')
    const titleLabel = lookup(pt, 'cultivarsDetails.sourceTitle')
    const urlLabel = lookup(pt, 'cultivarsDetails.sourceUrl')

    it('adds, reorders and removes sources, and saves the list as arranged', async () => {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { sources: [first, second] })))
      updateMock.mockResolvedValue(details('d-a', A.id))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      await user.click(within(dialog).getByRole('button', { name: addLabel }))
      const added = await within(dialog).findByRole('group', { name: entryName(3) })
      await user.type(within(added).getByLabelText(titleLabel), 'Terceira')

      await user.click(within(dialog).getByRole('button', { name: move(1, 'Down') }))
      expect(within(within(dialog).getByRole('group', { name: entryName(1) })).getByLabelText(titleLabel)).toHaveValue('Segunda')

      await user.click(within(dialog).getByRole('button', { name: remove(2) }))
      await waitFor(() => expect(within(dialog).queryByRole('group', { name: entryName(3) })).not.toBeInTheDocument())
      await user.click(within(dialog).getByRole('button', { name: saveLabel }))

      await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
      expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({
        sources: [
          { type: 'unipasto', title: 'Segunda', url: null, checked_on: null },
          { type: 'other', title: 'Terceira', url: null, checked_on: todayISO() },
        ],
      }))
    })

    it('stops the first from moving up, the last from moving down, and the list at ten', async () => {
      const full = Array.from({ length: 9 }, (_, i) => ({ ...second, title: `S${i}` }))
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { sources: full })))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      expect(within(dialog).getByRole('button', { name: move(1, 'Up') })).toBeDisabled()
      expect(within(dialog).getByRole('button', { name: move(9, 'Down') })).toBeDisabled()
      expect(within(dialog).getByRole('button', { name: move(1, 'Down') })).toBeEnabled()

      await user.click(within(dialog).getByRole('button', { name: addLabel }))
      expect(await within(dialog).findByRole('group', { name: entryName(10) })).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: addLabel })).toBeDisabled()
    })

    it('says so when there is none, and saves an empty list once the last is removed', async () => {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { sources: [first] })))
      updateMock.mockResolvedValue(details('d-a', A.id))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      await user.click(within(dialog).getByRole('button', { name: remove(1) }))
      expect(await within(dialog).findByText(lookup(pt, 'cultivarsDetails.noSources'))).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: saveLabel }))

      await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
      expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({ sources: [] }))
    })

    it('shows a bad link under its own source and holds the save', async () => {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { sources: [first, second] })))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      const entry = within(dialog).getByRole('group', { name: entryName(2) })
      await user.type(within(entry).getByLabelText(urlLabel), 'unipasto.com.br')
      await user.click(within(dialog).getByRole('button', { name: saveLabel }))

      expect(await within(entry).findByText(lookup(pt, 'cultivarsDetails.invalidSourceUrlError'))).toBeInTheDocument()
      expect(within(within(dialog).getByRole('group', { name: entryName(1) })).queryByText(lookup(pt, 'cultivarsDetails.invalidSourceUrlError'))).not.toBeInTheDocument()
      expect(updateMock).not.toHaveBeenCalled()
    })
  })

  it('shows an inverted range under its own field and holds the save', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { uses: ['pastejo'] })))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const dialog = await openDetails(user)
    await user.type(within(dialog).getByLabelText(minOf(dmYield)), '20')
    await user.type(within(dialog).getByLabelText(maxOf(dmYield)), '8')
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    expect(await within(dialog).findByText(lookup(pt, 'cultivarsDetails.rangeInvertedError'))).toBeInTheDocument()
    expect(within(dialog).getByLabelText(minOf(dmYield))).toHaveAttribute('aria-invalid', 'true')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('keeps a group for an unticked use folded until asked for', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { uses: ['pastejo'] })))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const dialog = await openDetails(user)
    const shade = lookup(pt, 'cultivarsDetails.shadeTolerance')
    expect(within(dialog).queryByRole('group', { name: shade })).not.toBeInTheDocument()

    const integration = within(dialog).getByRole('region', { name: lookup(pt, 'cultivarPage.integrationCard') })
    await user.click(within(integration).getByRole('button', { name: lookup(pt, 'cultivarPage.showGroup') }))
    expect(within(dialog).getByRole('group', { name: shade })).toBeInTheDocument()
  })

  it('shows and edits the server values when the cache is stale', async () => {
    await cacheCultivarDetails(details('d-a', A.id, { drought_tolerance: 1 }))
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { drought_tolerance: 5 })))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const fit = await screen.findByRole('region', { name: fitCard })
    expect(await within(fit).findByText(lookup(pt, 'cultivarsDetails.scale5'))).toBeInTheDocument()
    expect(within(fit).queryByText(lookup(pt, 'cultivarsDetails.scale1'))).not.toBeInTheDocument()

    const dialog = await openDetails(user)
    expect(within(within(dialog).getByRole('group', { name: drought })).getByRole('button', { name: 'Alta' }))
      .toHaveAttribute('aria-pressed', 'true')
  })

  it('creates the record when the server has none, even over a stale cache', async () => {
    await cacheCultivarDetails(details('d-gone', A.id, { drought_tolerance: 1 }))
    getByIDMock.mockResolvedValue(served(A, null))
    createMock.mockResolvedValue(details('d-new', A.id, { drought_tolerance: 5 }))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const fit = await screen.findByRole('region', { name: fitCard })
    await waitFor(() => expect(within(fit).queryByText(lookup(pt, 'cultivarsDetails.scale1'))).not.toBeInTheDocument())
    const dialog = await openDetails(user)
    await user.click(within(within(dialog).getByRole('group', { name: drought })).getByRole('button', { name: 'Alta' }))
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['range_negative', pt.cultivarsDetails.rangeNegativeError],
    ['invalid_date', pt.cultivarsDetails.invalidDateError],
  ])('explains a %s rejection in the toast and keeps the dialog open', async (code, message) => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { drought_tolerance: 5 })))
    updateMock.mockRejectedValue(new ApiError('rejected', 400, code))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const dialog = await openDetails(user)
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: editDetails })).toBeInTheDocument()
  })

  it('offers the Pasto Certo fill only on a desktop width', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id)))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const dialog = await openDetails(user)
    expect(within(dialog).queryByLabelText(lookup(pt, 'pastoCerto.linkLabel'))).not.toBeInTheDocument()
  })

  it('fills from a Pasto Certo page, marks what it filled and clears what the page lacks', async () => {
    const spy = atDesktop()
    try {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { cold_tolerance: 3 })))
      readMock.mockResolvedValue({
        common_name: 'Capim', cultivar: 'Zuri', source_url: 'https://www.pastocerto.com/details/zuri',
        values: { drought_tolerance: 5, dm_yield_t_ha_year: { lower: '8', upper: '20' } },
        missing: ['cold_tolerance'],
        unrecognised: [],
      })
      updateMock.mockResolvedValue(details('d-a', A.id))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      await user.type(within(dialog).getByLabelText(lookup(pt, 'pastoCerto.linkLabel')), 'https://www.pastocerto.com/details/zuri')
      await user.click(within(dialog).getByRole('button', { name: lookup(pt, 'pastoCerto.fillButton') }))

      expect(await within(dialog).findByText(lookup(pt, 'pastoCerto.readDone').replace('{{cultivar}}', 'Zuri'))).toBeInTheDocument()
      expect(readMock).toHaveBeenCalledWith('https://www.pastocerto.com/details/zuri')
      expect(within(dialog).getByLabelText(minOf(dmYield))).toHaveValue('8')
      expect(within(dialog).getAllByText(lookup(pt, 'pastoCerto.fromPage')).length).toBeGreaterThan(0)

      await user.click(within(dialog).getByRole('button', { name: saveLabel }))
      await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
      expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({
        drought_tolerance: 5,
        cold_tolerance: null,
        dm_yield_t_ha_year: { lower: '8', upper: '20' },
        sources: [
          { type: 'embrapa', title: 'Pasto Certo', url: 'https://www.pastocerto.com/details/zuri', checked_on: todayISO() },
        ],
      }))
    } finally {
      spy.mockRestore()
    }
  })

  it('links to Pasto Certo in a new tab, to find the page to paste', async () => {
    const spy = atDesktop()
    try {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id)))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      const link = within(dialog).getByRole('link', { name: lookup(pt, 'pastoCerto.openSite') })
      expect(link).toHaveAttribute('href', 'https://www.pastocerto.com/')
      expect(link).toHaveAttribute('target', '_blank')
    } finally {
      spy.mockRestore()
    }
  })

  it('refuses a link that is not a Pasto Certo cultivar page without calling the API', async () => {
    const spy = atDesktop()
    try {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id)))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      await user.type(within(dialog).getByLabelText(lookup(pt, 'pastoCerto.linkLabel')), 'https://example.com/x')
      await user.click(within(dialog).getByRole('button', { name: lookup(pt, 'pastoCerto.fillButton') }))

      expect(await within(dialog).findByText(lookup(pt, 'pastoCerto.urlInvalidError'))).toBeInTheDocument()
      expect(readMock).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  it('names the reader being down rather than a generic failure', async () => {
    const spy = atDesktop()
    try {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id)))
      readMock.mockRejectedValue(new ApiError('down', 503, 'reader_unavailable'))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      await user.type(within(dialog).getByLabelText(lookup(pt, 'pastoCerto.linkLabel')), 'https://www.pastocerto.com/details/zuri')
      await user.click(within(dialog).getByRole('button', { name: lookup(pt, 'pastoCerto.fillButton') }))

      expect(await within(dialog).findByText(lookup(pt, 'pastoCerto.readerUnavailableError'))).toBeInTheDocument()
    } finally {
      spy.mockRestore()
    }
  })

  it('blames Pasto Certo, not the reader, when the site does not answer', async () => {
    const spy = atDesktop()
    try {
      getByIDMock.mockResolvedValue(served(A, details('d-a', A.id)))
      readMock.mockRejectedValue(new ApiError('down', 502, 'pasto_certo_unreachable'))
      const user = userEvent.setup()

      renderAt(`/cultivars/${A.id}`)
      const dialog = await openDetails(user)
      await user.type(within(dialog).getByLabelText(lookup(pt, 'pastoCerto.linkLabel')), 'https://www.pastocerto.com/details/zuri')
      await user.click(within(dialog).getByRole('button', { name: lookup(pt, 'pastoCerto.fillButton') }))

      expect(await within(dialog).findByText(lookup(pt, 'pastoCerto.siteUnreachableError'))).toBeInTheDocument()
    } finally {
      spy.mockRestore()
    }
  })

  it('returns to the list after a delete', async () => {
    getByIDMock.mockResolvedValue(served(A, null))
    deleteMock.mockResolvedValue(undefined)
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    await screen.findByRole('heading', { name: 'Zuri' })
    await user.click(screen.getByRole('button', { name: lookup(pt, 'common.moreActions') }))
    await user.click(await screen.findByRole('menuitem', { name: lookup(pt, 'cultivars.deleteAria') }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: lookup(pt, 'cultivars.confirmButton') }))

    expect(await screen.findByText('list')).toBeInTheDocument()
    expect(deleteMock).toHaveBeenCalledWith(A.id)
  })
})

describe('CultivarPage details file', () => {
  const kebab = lookup(pt, 'common.moreActions')
  const exportItem = lookup(pt, 'detailsTransfer.exportDetails')
  const importItem = lookup(pt, 'detailsTransfer.importDetails')
  const fromFile = lookup(pt, 'detailsTransfer.fromFile')

  function fileOf(entries: unknown[]) {
    const body = JSON.stringify({ format: 'sator-cultivar-details', version: 2, exported_at: '', cultivars: entries })
    return new File([body], 'detalhes.json', { type: 'application/json' })
  }
  const entry = (name: string, extra: Record<string, unknown> = {}) => ({
    name, is_brs: false, species: null, details: { drought_tolerance: 5, dm_yield_t_ha_year: { lower: '8', upper: '20' } }, ...extra,
  })

  async function pageReady(d: CultivarDetailsResponse | null) {
    getByIDMock.mockResolvedValue(served(A, d))
    renderAt(`/cultivars/${A.id}`)
    const button = await screen.findByRole('button', { name: editDetails })
    await waitFor(() => expect(button).toBeEnabled())
  }

  const picker = () => screen.getByLabelText(importItem, { selector: 'input' })

  it('exports the cultivar as the shared envelope with its identity and details', async () => {
    await pageReady(details('d-a', A.id, { drought_tolerance: 4, sources: [{ type: 'embrapa', title: null, url: null, checked_on: null }] }))
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: kebab }))
    await user.click(await screen.findByRole('menuitem', { name: exportItem }))

    await waitFor(() => expect(saveBlobMock).toHaveBeenCalledTimes(1))
    const [blob, filename] = saveBlobMock.mock.calls[0] as [Blob, string]
    expect(filename).toMatch(/^detalhes-zuri-\d{4}-\d{2}-\d{2}\.json$/)
    const file = JSON.parse(await blob.text())
    expect(file.format).toBe('sator-cultivar-details')
    expect(file.cultivars).toHaveLength(1)
    expect(file.cultivars[0]).toMatchObject({ name: 'Zuri', is_brs: true, species: 'Megathyrsus maximus' })
    expect(file.version).toBe(2)
    expect(file.cultivars[0].details.drought_tolerance).toBe(4)
    expect(file.cultivars[0].details.sources).toEqual([{ type: 'embrapa', title: null, url: null, checked_on: null }])
    expect(file.cultivars[0].details).not.toHaveProperty('source')
  })

  it('has nothing to export while the cultivar has no details', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: kebab }))
    expect(await screen.findByRole('menuitem', { name: exportItem })).toHaveAttribute('aria-disabled', 'true')
  })

  it('prefills the details form from the entry with this name, marks it, and saves nothing until Salvar', async () => {
    await pageReady(details('d-a', A.id, { cold_tolerance: 3 }))
    updateMock.mockResolvedValue(details('d-a', A.id))
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Marandu'), entry('zuri ')]))

    const dialog = await screen.findByRole('dialog', { name: editDetails })
    expect(within(dialog).getByLabelText(minOf(dmYield))).toHaveValue('8')
    expect(within(dialog).getByLabelText(maxOf(dmYield))).toHaveValue('20')
    expect(within(within(dialog).getByRole('group', { name: drought })).getByRole('button', { name: 'Alta' }))
      .toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getAllByText(fromFile).length).toBeGreaterThan(0)
    expect(within(dialog).getByText(lookup(pt, 'detailsTransfer.bannerSame'))).toBeInTheDocument()
    expect(updateMock).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()

    await user.click(within(dialog).getByRole('button', { name: saveLabel }))
    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    // Um campo que o arquivo não traz fica como o registro tem.
    expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({
      drought_tolerance: 5, dm_yield_t_ha_year: { lower: '8', upper: '20' }, cold_tolerance: 3,
    }))
  })

  it('names a nameless entry by its place in the file, never as this cultivar', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    const nameless: Record<string, unknown> = { ...entry('x') }
    delete nameless.name
    await user.upload(picker(), fileOf([nameless]))

    const dialog = await screen.findByRole('dialog', { name: editDetails })
    expect(within(dialog).getByText(lookup(pt, 'detailsTransfer.bannerOther').replace('{{name}}', '#1'))).toBeInTheDocument()
  })

  it('takes the only entry of another name and says whose details they are', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Marandu')]))

    const dialog = await screen.findByRole('dialog', { name: editDetails })
    expect(within(dialog).getByText(lookup(pt, 'detailsTransfer.bannerOther').replace('{{name}}', 'Marandu'))).toBeInTheDocument()
    expect(within(dialog).getByLabelText(minOf(dmYield))).toHaveValue('8')
  })

  it('never changes the open cultivar identity from a file', async () => {
    await pageReady(null)
    createMock.mockResolvedValue(details('d-new', A.id))
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Zuri', { is_brs: false, species: null })]))
    const dialog = await screen.findByRole('dialog', { name: editDetails })
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(vi.mocked(updateMock)).not.toHaveBeenCalled()
  })

  it('refuses a file with several entries and none of this name, opening nothing', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Marandu'), entry('Mombaça')]))

    expect(await screen.findByText(lookup(pt, 'detailsTransfer.pickNoMatch').replace('{{name}}', 'Zuri'))).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('refuses an entry without details', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Zuri', { details: null })]))

    expect(await screen.findByText(lookup(pt, 'detailsTransfer.pickNoDetails'))).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows a range the form refuses under its field and holds the save', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Zuri', { details: { dm_yield_t_ha_year: { lower: '30', upper: '3' } } })]))
    const dialog = await screen.findByRole('dialog', { name: editDetails })
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    expect(await within(dialog).findByText(lookup(pt, 'cultivarsDetails.rangeInvertedError'))).toBeInTheDocument()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('discards the file on Cancelar and the next plain edit opens unmarked', async () => {
    await pageReady(null)
    const user = userEvent.setup()

    await user.upload(picker(), fileOf([entry('Zuri')]))
    const dialog = await screen.findByRole('dialog', { name: editDetails })
    await user.click(within(dialog).getByRole('button', { name: lookup(pt, 'common.close') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(createMock).not.toHaveBeenCalled()

    const reopened = await openDetails(user)
    expect(within(reopened).queryByLabelText(minOf(dmYield))).not.toBeInTheDocument()
    expect(within(reopened).queryByText(fromFile)).not.toBeInTheDocument()
  })
})
