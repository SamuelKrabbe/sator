import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, userEvent, within } from '@/test/utils'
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
import { CultivarDetailsDrawer } from './index'

const { getByIDMock, updateMock, createMock, listMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  getByIDMock: vi.fn(),
  updateMock: vi.fn(),
  createMock: vi.fn(),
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
  deleteCultivar: vi.fn(),
  deleteCultivarDetails: vi.fn(),
}))

const pt = dictionaries.pt
const editLabel = lookup(pt, 'cultivarsDetails.editButton')
const addLabel = lookup(pt, 'cultivarsDetails.addDetailsButton')
const saveLabel = lookup(pt, 'cultivarsDetails.saveButton')
const rainfallLabel = lookup(pt, 'cultivarsDetails.minRainfallMm')

function cultivar(id: string, name: string): CultivarResponse {
  return {
    id, name, created_by: 'u', updated_by: 'u', created_at: '', updated_at: '',
    is_brs: false, species: null, species_genus: null, species_label: null,
  }
}

function details(id: string, cultivarId: string, rainfall: number): CultivarDetailsResponse {
  return { id, cultivar_id: cultivarId, rainfall_min_mm: rainfall }
}

function served(c: CultivarResponse, d: CultivarDetailsResponse | null): CultivarWithDetailsResponse {
  return { ...c, details: d }
}

const A = cultivar('cult-a', 'Marandu')
const B = cultivar('cult-b', 'Zuri')

function drawer(c: CultivarResponse) {
  return (
    <EventsContext.Provider value={{ lastEvent: null, error: null }}>
      <CultivarsProvider>
        <CultivarDetailsDrawer cultivar={c} open onClose={() => {}} />
      </CultivarsProvider>
    </EventsContext.Provider>
  )
}

beforeEach(async () => {
  vi.clearAllMocks()
  listMock.mockResolvedValue([])
  await deleteCachedCultivarDetails()
})

describe('CultivarDetailsDrawer freshness', () => {
  it('shows and submits the server values when the cache is stale', async () => {
    await cacheCultivarDetails(details('d-a', A.id, 500))
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, 900)))
    updateMock.mockResolvedValue(details('d-a', A.id, 900))
    const user = userEvent.setup()

    render(drawer(A))

    expect(await screen.findByText('900 mm')).toBeInTheDocument()
    expect(screen.queryByText('500 mm')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: editLabel }))
    expect(screen.getByLabelText(rainfallLabel)).toHaveValue(900)

    await user.click(screen.getByRole('button', { name: saveLabel }))
    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1))
    expect(updateMock).toHaveBeenCalledWith(A.id, expect.objectContaining({ rainfall_min_mm: 900 }))
    expect(getByIDMock).toHaveBeenCalledWith(A.id)
  })

  it('ignores a late response for a cultivar that is no longer open', async () => {
    let resolveA: (v: CultivarWithDetailsResponse) => void = () => {}
    getByIDMock.mockImplementation((id: string) =>
      id === A.id
        ? new Promise<CultivarWithDetailsResponse>((resolve) => { resolveA = resolve })
        : Promise.resolve(served(B, details('d-b', B.id, 700))),
    )

    const { rerender } = render(drawer(A))
    await waitFor(() => expect(getByIDMock).toHaveBeenCalledWith(A.id))

    rerender(drawer(B))
    expect(await screen.findByText('700 mm')).toBeInTheDocument()

    resolveA(served(A, details('d-a', A.id, 111)))
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.getByText('700 mm')).toBeInTheDocument()
    expect(screen.queryByText('111 mm')).not.toBeInTheDocument()
  })

  it('falls back to the cached record, still editable, when the fetch fails', async () => {
    await cacheCultivarDetails(details('d-a', A.id, 500))
    getByIDMock.mockRejectedValue(new Error('offline'))
    const user = userEvent.setup()
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(drawer(A))

    expect(await screen.findByText('500 mm')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: editLabel }))
    expect(screen.getByLabelText(rainfallLabel)).toHaveValue(500)
  })

  it('drops a cached record the server no longer has, so the save creates', async () => {
    await cacheCultivarDetails(details('d-gone', A.id, 500))
    getByIDMock.mockResolvedValue(served(A, null))
    createMock.mockResolvedValue(details('d-new', A.id, 300))
    const user = userEvent.setup()

    render(drawer(A))

    await user.click(await screen.findByRole('button', { name: addLabel }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(rainfallLabel), '300')
    await user.click(within(dialog).getByRole('button', { name: saveLabel }))

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1))
    expect(updateMock).not.toHaveBeenCalled()
    expect(createMock).toHaveBeenCalledWith(A.id, expect.objectContaining({ rainfall_min_mm: 300 }))
  })

  it.each([
    ['rainfall_negative', pt.cultivarsDetails.rainfallNegativeError],
    ['indicator_out_of_range', pt.cultivarsDetails.indicatorOutOfRangeError],
    ['range_inverted', pt.cultivarsDetails.rangeInvertedError],
  ])('explains a %s rejection in the toast', async (code, message) => {
    getByIDMock.mockResolvedValue(served(A, details('d-a', A.id, 900)))
    updateMock.mockRejectedValue(new ApiError('rejected', 400, code))
    const user = userEvent.setup()

    render(drawer(A))
    await user.click(await screen.findByRole('button', { name: editLabel }))
    await user.click(screen.getByRole('button', { name: saveLabel }))

    expect(await screen.findByText(message)).toBeInTheDocument()
  })
})
