import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, userEvent, waitFor, within } from '@/test/utils'
import { dictionaries, lookup } from '@/i18n'
import { ApiError } from '@/lib/api'
import type { CultivarWithDetailsResponse } from '@/features/cultivars'
import { CultivarsTransfer } from './CultivarsTransfer'

const { listMock, speciesMock, createMock, updateMock, createDetailsMock, updateDetailsMock, saveBlobMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  speciesMock: vi.fn(),
  createMock: vi.fn(),
  updateMock: vi.fn(),
  createDetailsMock: vi.fn(),
  updateDetailsMock: vi.fn(),
  saveBlobMock: vi.fn(),
}))

vi.mock('@/features/cultivars/api', () => ({
  getCultivarsWithDetails: listMock,
  getCultivarSpecies: speciesMock,
  createCultivar: createMock,
  updateCultivar: updateMock,
  createCultivarDetails: createDetailsMock,
  updateCultivarDetails: updateDetailsMock,
}))
vi.mock('@/utils/download', () => ({ saveBlob: saveBlobMock }))

const pt = dictionaries.pt
const text = (key: Parameters<typeof lookup>[1]) => lookup(pt, key)

function cultivar(name: string, extra: Partial<CultivarWithDetailsResponse> = {}): CultivarWithDetailsResponse {
  return {
    id: `id-${name}`, name, created_by: 'u', updated_by: 'u', created_at: '', updated_at: '',
    is_brs: false, species: null, species_genus: null, species_label: null, details: null, ...extra,
  }
}

function fileOf(entries: unknown[], over: Record<string, unknown> = {}) {
  const body = JSON.stringify({ format: 'sator-cultivar-details', version: 2, exported_at: '', cultivars: entries, ...over })
  return new File([body], 'detalhes.json', { type: 'application/json' })
}

const entry = (name: string, extra: Record<string, unknown> = {}) => ({ name, is_brs: false, species: null, details: null, ...extra })

beforeEach(() => {
  vi.clearAllMocks()
  listMock.mockResolvedValue([])
  speciesMock.mockResolvedValue([{ value: 'Megathyrsus maximus', genus: 'Panicum', label: 'Panicum maximum' }])
  createMock.mockImplementation(async (data: { name: string }) => cultivar(data.name))
  updateMock.mockResolvedValue(cultivar('x'))
  createDetailsMock.mockResolvedValue({ id: 'd', cultivar_id: 'c' })
  updateDetailsMock.mockResolvedValue({ id: 'd', cultivar_id: 'c' })
})

function renderMenu() {
  return render(<CultivarsTransfer />)
}

async function upload(file: File) {
  const user = userEvent.setup()
  renderMenu()
  await user.upload(screen.getByLabelText(text('detailsTransfer.importCultivars'), { selector: 'input' }), file)
  return user
}

const reviewDialog = () => screen.findByRole('dialog', { name: text('detailsTransfer.reviewTitle') })

describe('CultivarsTransfer', () => {
  it('exports every cultivar into one file named for the day', async () => {
    listMock.mockResolvedValue([
      cultivar('Zuri', { is_brs: true, species: 'Megathyrsus maximus', details: { id: 'd', cultivar_id: 'id-Zuri', drought_tolerance: 4 } }),
      cultivar('Marandu'),
    ])
    const user = userEvent.setup()
    renderMenu()

    await user.click(screen.getByRole('button', { name: text('detailsTransfer.menuLabel') }))
    await user.click(await screen.findByRole('menuitem', { name: text('detailsTransfer.exportCultivars') }))

    await waitFor(() => expect(saveBlobMock).toHaveBeenCalledTimes(1))
    const [blob, filename] = saveBlobMock.mock.calls[0] as [Blob, string]
    expect(filename).toMatch(/^detalhes-cultivares-\d{4}-\d{2}-\d{2}\.json$/)
    const file = JSON.parse(await blob.text())
    expect(file.format).toBe('sator-cultivar-details')
    expect(file.cultivars.map((c: { name: string }) => c.name)).toEqual(['Marandu', 'Zuri'])
    expect(file.cultivars[0].details).toBeNull()
    expect(file.cultivars[1].details.drought_tolerance).toBe(4)
  })

  it('refuses a file of the wrong format with a message and no dialog', async () => {
    await upload(fileOf([], { format: 'other' }))

    expect(await screen.findByText(text('detailsTransfer.errorWrongFormat'))).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(listMock).not.toHaveBeenCalled()
  })

  it('names the version it cannot read', async () => {
    await upload(fileOf([entry('Zuri')], { version: 1 }))
    expect(await screen.findByText(text('detailsTransfer.errorWrongVersion').replace('{{version}}', '1'))).toBeInTheDocument()
  })

  it('summarises the plan, and cancel writes nothing', async () => {
    listMock.mockResolvedValue([
      cultivar('Marandu', { is_brs: false }),
      cultivar('Zuri', { details: { id: 'd', cultivar_id: 'id-Zuri', drought_tolerance: 1 } }),
      cultivar('Aruana'),
      cultivar('Quieta'),
    ])
    const user = await upload(fileOf([
      entry('Mombaça', { species: 'Megathyrsus maximus' }),
      entry('Aruanã'),
      entry('marandu', { is_brs: true, details: { drought_tolerance: 5 } }),
      entry('ZURI', { details: { drought_tolerance: 2 } }),
      entry('Quieta'),
      entry('Ruim', { species: 'Panicum fantasma' }),
    ]))

    const dialog = await reviewDialog()
    expect(within(dialog).getByRole('checkbox', { name: /Mombaça/ })).toBeChecked()
    // Aruanã difere de Aruana só por um acento: sinalizada e deixada desmarcada.
    expect(within(dialog).getByRole('checkbox', { name: /Aruanã/ })).not.toBeChecked()
    expect(within(dialog).getByText(text('detailsTransfer.nearMiss').replace('{{name}}', 'Aruana'))).toBeInTheDocument()
    expect(within(dialog).getByText(text('detailsTransfer.changeLine')
      .replace('{{field}}', text('detailsTransfer.fieldIsBrs'))
      .replace('{{from}}', text('detailsTransfer.valueNo'))
      .replace('{{to}}', text('detailsTransfer.valueYes')))).toBeInTheDocument()
    expect(within(dialog).getByText(text('detailsTransfer.detailsFirst').replace('{{count}}', '1'))).toBeInTheDocument()
    expect(within(dialog).getByText(text('detailsTransfer.detailsReplace').replace('{{count}}', '1'))).toBeInTheDocument()
    expect(within(dialog).getByText(text('detailsTransfer.unchanged').replace('{{count}}', '1'))).toBeInTheDocument()
    expect(within(dialog).getByText(text('detailsTransfer.invalidLine')
      .replace('{{name}}', 'Ruim')
      .replace('{{reason}}', text('detailsTransfer.reasonUnknownSpecies').replace('{{value}}', 'Panicum fantasma')))).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: text('common.cancel') }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    for (const write of [createMock, updateMock, createDetailsMock, updateDetailsMock]) expect(write).not.toHaveBeenCalled()
  })

  it('writes on confirm: creates the cultivar then its details, patches identity, creates or replaces details', async () => {
    listMock.mockResolvedValue([
      cultivar('Marandu'),
      cultivar('Zuri', { details: { id: 'd', cultivar_id: 'id-Zuri', drought_tolerance: 1 } }),
    ])
    const user = await upload(fileOf([
      entry('Mombaça', { is_brs: true, species: 'Megathyrsus maximus', details: { drought_tolerance: 3 } }),
      entry('Marandu', { is_brs: true, details: { drought_tolerance: 5 } }),
      entry('Zuri', { details: { drought_tolerance: 2 } }),
    ]))

    const dialog = await reviewDialog()
    await user.click(within(dialog).getByRole('button', { name: text('detailsTransfer.confirm') }))

    expect(await screen.findByText(text('detailsTransfer.doneSaved').replace('{{count}}', '3'))).toBeInTheDocument()
    expect(createMock).toHaveBeenCalledWith({ name: 'Mombaça', is_brs: true, species: 'Megathyrsus maximus' })
    expect(createDetailsMock).toHaveBeenCalledWith('id-Mombaça', expect.objectContaining({ drought_tolerance: 3 }))
    expect(updateMock).toHaveBeenCalledWith('id-Marandu', { is_brs: true })
    expect(createDetailsMock).toHaveBeenCalledWith('id-Marandu', expect.objectContaining({ drought_tolerance: 5 }))
    expect(updateDetailsMock).toHaveBeenCalledWith('id-Zuri', expect.objectContaining({ drought_tolerance: 2 }))
  })

  it('leaves out a new cultivar that is unticked', async () => {
    const user = await upload(fileOf([entry('Mombaça'), entry('Capim Novo')]))

    const dialog = await reviewDialog()
    await user.click(within(dialog).getByRole('checkbox', { name: /Capim Novo/ }))
    await user.click(within(dialog).getByRole('button', { name: text('detailsTransfer.confirm') }))

    await screen.findByText(text('detailsTransfer.doneSaved').replace('{{count}}', '1'))
    expect(createMock).toHaveBeenCalledTimes(1)
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mombaça' }))
  })

  it('reports a failure by name with the API message and still writes the rest', async () => {
    listMock.mockResolvedValue([cultivar('Marandu'), cultivar('Zuri')])
    updateDetailsMock.mockRejectedValue(new ApiError('cultivar bloqueada', 409, 'conflict'))
    createDetailsMock.mockImplementation(async (id: string) => {
      if (id === 'id-Marandu') throw new ApiError('intervalo invertido', 400, 'range_inverted')
      return { id: 'd', cultivar_id: id }
    })
    const user = await upload(fileOf([
      entry('Marandu', { details: { drought_tolerance: 5 } }),
      entry('Zuri', { details: { drought_tolerance: 2 } }),
    ]))

    const dialog = await reviewDialog()
    await user.click(within(dialog).getByRole('button', { name: text('detailsTransfer.confirm') }))

    expect(await screen.findByText(text('detailsTransfer.failureLine')
      .replace('{{name}}', 'Marandu')
      .replace('{{error}}', text('cultivarsDetails.rangeInvertedError')))).toBeInTheDocument()
    expect(screen.getByText(text('detailsTransfer.doneSaved').replace('{{count}}', '1'))).toBeInTheDocument()
    expect(createDetailsMock).toHaveBeenCalledWith('id-Zuri', expect.anything())
  })

  it('has nothing to confirm when the file changes nothing', async () => {
    listMock.mockResolvedValue([cultivar('Marandu')])
    await upload(fileOf([entry('Marandu')]))

    const dialog = await reviewDialog()
    expect(within(dialog).getByText(text('detailsTransfer.nothingToWrite'))).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: text('detailsTransfer.confirm') })).toBeDisabled()
  })
})
