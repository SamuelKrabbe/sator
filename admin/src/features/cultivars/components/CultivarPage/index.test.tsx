import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { render, screen, waitFor, userEvent, within } from '@/test/utils'
import { PageHeaderProvider } from '@/components/layout/PageHeaderContext'
import { EventsContext } from '@/features/events'
import { dictionaries, lookup } from '@/i18n'
import {
  CultivarsProvider,
  cacheCultivarDetails,
  deleteCachedCultivarDetails,
  type CultivarDetailsResponse,
  type CultivarResponse,
  type CultivarWithDetailsResponse,
} from '@/features/cultivars'
import { ApiError } from '@/lib/api'
import { CultivarPage } from './index'

const { getByIDMock, updateMock, createMock, listMock, deleteMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  getByIDMock: vi.fn(),
  updateMock: vi.fn(),
  createMock: vi.fn(),
  deleteMock: vi.fn(),
}))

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
}))

const pt = dictionaries.pt
const editLabel = lookup(pt, 'cultivarsDetails.editButton')
const saveLabel = lookup(pt, 'cultivarsDetails.saveButton')
const rainfallLabel = lookup(pt, 'cultivarsDetails.minRainfall')
const cycleCard = lookup(pt, 'cultivarPage.cycleCard')
const usageCard = lookup(pt, 'cultivarPage.usageCard')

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

describe('CultivarPage', () => {
  it('heads with the name, BRS and the trade genus, and shows values with their units', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, {
      height_cm: { lower: '100', upper: '150' }, rainfall_min_mm: 800, ind_cold_tolerance: 5,
    })))

    renderAt(`/cultivars/${A.id}`)

    expect(await screen.findByRole('heading', { name: 'Zuri' })).toBeInTheDocument()
    expect(screen.getByText('BRS')).toBeInTheDocument()
    expect(screen.getByText('Megathyrsus maximus')).toBeInTheDocument()
    const cycle = cardNamed(cycleCard)
    expect(await within(cycle).findByText('100–150')).toBeInTheDocument()
    expect(within(cycle).getByText('800')).toBeInTheDocument()
    // Nothing recorded reads as a dash, not as an empty row.
    expect(within(cycle).getAllByText('—').length).toBeGreaterThan(0)
  })

  it('says the cultivar is gone for an unknown id, with a way back', async () => {
    renderAt('/cultivars/missing')

    expect(await screen.findByText(lookup(pt, 'cultivarPage.notFoundTitle'))).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: lookup(pt, 'cultivarPage.backToList') }))
    expect(await screen.findByText('list')).toBeInTheDocument()
  })

  it('edits one card at a time and saves the server values the others left alone', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { rainfall_min_mm: 800, ind_palatability: 15 })))
    updateMock.mockResolvedValue(details('d-a', A.id, { rainfall_min_mm: 900, ind_palatability: 15 }))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const cycle = await screen.findByRole('region', { name: cycleCard })
    await within(cycle).findByText('800')

    await user.click(within(cycle).getByRole('button', { name: editLabel }))
    expect(within(cardNamed(usageCard)).getByRole('button', { name: editLabel })).toBeDisabled()

    const rainfall = within(cycle).getByLabelText(rainfallLabel)
    await user.clear(rainfall)
    await user.type(rainfall, '900')
    await user.click(within(cycle).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({ rainfall_min_mm: 900, ind_palatability: 15 }))
  })

  it('shows an inverted range under its own field and holds the save', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id)))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const cycle = await screen.findByRole('region', { name: cycleCard })
    await waitFor(() => expect(within(cycle).getByRole('button', { name: editLabel })).toBeEnabled())
    await user.click(within(cycle).getByRole('button', { name: editLabel }))

    const height = lookup(pt, 'cultivarsDetails.height')
    await user.type(within(cycle).getByLabelText(`${height}, ${lookup(pt, 'cultivarsDetails.minPlaceholder')}`), '150')
    await user.type(within(cycle).getByLabelText(`${height}, ${lookup(pt, 'cultivarsDetails.maxPlaceholder')}`), '100')

    expect(within(cycle).getByRole('alert')).toHaveTextContent(lookup(pt, 'cultivarsDetails.rangeInvertedError'))
    expect(within(cycle).getByRole('button', { name: saveLabel })).toBeDisabled()
  })

  it('sends a cleared text as an empty string, so the API clears it', async () => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, {
      usage: { pt: 'Pastejo', en: 'Grazing', es: 'Pastoreo', source_lang: 'pt' },
    })))
    updateMock.mockResolvedValue(details('d-a', A.id))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const usage = await screen.findByRole('region', { name: usageCard })
    await within(usage).findByText('Pastejo')
    await user.click(within(usage).getByRole('button', { name: editLabel }))
    await user.clear(within(usage).getByLabelText(lookup(pt, 'cultivarsDetails.usage')))
    await user.click(within(usage).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({ usage: '' })))
  })

  it('shows and edits the server values when the cache is stale', async () => {
    await cacheCultivarDetails(details('d-a', A.id, { rainfall_min_mm: 500 }))
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { rainfall_min_mm: 900 })))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const cycle = await screen.findByRole('region', { name: cycleCard })

    expect(await within(cycle).findByText('900')).toBeInTheDocument()
    expect(within(cycle).queryByText('500')).not.toBeInTheDocument()
    await user.click(within(cycle).getByRole('button', { name: editLabel }))
    expect(within(cycle).getByLabelText(rainfallLabel)).toHaveValue(900)
  })

  it('creates the record when the server has none, even over a stale cache', async () => {
    await cacheCultivarDetails(details('d-gone', A.id, { rainfall_min_mm: 500 }))
    getByIDMock.mockResolvedValue(served(A, null))
    createMock.mockResolvedValue(details('d-new', A.id, { rainfall_min_mm: 300 }))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const cycle = await screen.findByRole('region', { name: cycleCard })
    await waitFor(() => expect(within(cycle).queryByText('500')).not.toBeInTheDocument())
    await waitFor(() => expect(within(cycle).getByRole('button', { name: editLabel })).toBeEnabled())
    await user.click(within(cycle).getByRole('button', { name: editLabel }))
    await user.type(within(cycle).getByLabelText(rainfallLabel), '300')
    await user.click(within(cycle).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each([
    ['rainfall_negative', pt.cultivarsDetails.rainfallNegativeError],
    ['indicator_out_of_range', pt.cultivarsDetails.indicatorOutOfRangeError],
  ])('explains a %s rejection in the toast', async (code, message) => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, { rainfall_min_mm: 900 })))
    updateMock.mockRejectedValue(new ApiError('rejected', 400, code))
    const user = userEvent.setup()

    renderAt(`/cultivars/${A.id}`)
    const cycle = await screen.findByRole('region', { name: cycleCard })
    await within(cycle).findByText('900')
    await user.click(within(cycle).getByRole('button', { name: editLabel }))
    await user.click(within(cycle).getByRole('button', { name: saveLabel }))

    expect(await screen.findByText(message)).toBeInTheDocument()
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
