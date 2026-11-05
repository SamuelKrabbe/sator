import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { PageHeaderProvider, PAGE_ACTIONS_SLOT_ID } from '@/components/layout/PageHeaderContext'
import { toaster } from '@/components/ui'
import { ApiError } from '@/lib/api'
import type { PartnerResponse } from '@/features/partners'
import { fireEvent, render, screen, userEvent, waitFor, within } from '@/test/utils'
import type { FooterEntry } from '../types'
import { FooterPage } from './FooterPage'

const { getFooterEntriesMock, createFooterEntryMock, updateFooterEntryMock, deleteFooterEntryMock, reorderFooterEntriesMock, partnersState } = vi.hoisted(() => ({
    getFooterEntriesMock: vi.fn(),
    createFooterEntryMock: vi.fn(),
    updateFooterEntryMock: vi.fn(),
    deleteFooterEntryMock: vi.fn(),
    reorderFooterEntriesMock: vi.fn(),
    partnersState: { partners: [] as PartnerResponse[] },
}))

vi.mock('@/features/footer/api', () => ({
    getFooterEntries: getFooterEntriesMock,
    createFooterEntry: createFooterEntryMock,
    updateFooterEntry: updateFooterEntryMock,
    deleteFooterEntry: deleteFooterEntryMock,
    reorderFooterEntries: reorderFooterEntriesMock,
}))
vi.mock('@/features/partners', () => ({ usePartners: () => partnersState }))
vi.mock('@/features/images/api', () => ({
    getImageURL: vi.fn().mockResolvedValue({ url: '', expires_at: '' }),
    getImageURLs: vi.fn().mockResolvedValue({}),
}))

function entry(overrides: Partial<FooterEntry> = {}): FooterEntry {
    return {
        id: 'entry-1',
        position: 0,
        partner_id: null,
        name: 'MHM',
        logo_image_id: '',
        logo_plate: 'light',
        website_url: 'https://mhm.example',
        ...overrides,
    }
}

function partner(id: string, name: string): PartnerResponse {
    return { id, name, slug: id, logo_image_id: '', is_active: true, created_at: '', updated_at: '' }
}

const basso = entry({ id: 'entry-basso', partner_id: 'partner-basso', name: 'Basso', website_url: 'https://basso.example' })
const mhm = entry({ id: 'entry-mhm', position: 1 })

function renderPage() {
    const user = userEvent.setup()
    render(
        <MemoryRouter>
            <PageHeaderProvider>
                <div id={PAGE_ACTIONS_SLOT_ID} />
                <FooterPage />
            </PageHeaderProvider>
        </MemoryRouter>,
    )
    return user
}

function rowNames(): string[] {
    // \D pula o número de posição da linha.
    return screen.getAllByRole('listitem').map((li) => within(li).getAllByText(/\D/)[0].textContent ?? '')
}

// O setup fixa matchMedia para nunca casar, que é o layout de celular.
function atWidthSmAndUp() {
    return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: true, media: query, onchange: null,
        addListener: () => { }, removeListener: () => { },
        addEventListener: () => { }, removeEventListener: () => { }, dispatchEvent: () => false,
    }))
}

beforeEach(() => {
    vi.restoreAllMocks()
    vi.clearAllMocks()
    partnersState.partners = []
    getFooterEntriesMock.mockResolvedValue([])
})

describe('FooterPage', () => {
    it('says the app falls back to Basso and MHM while the list is empty', async () => {
        renderPage()
        expect(await screen.findByText('Nenhuma empresa no rodapé')).toBeInTheDocument()
        expect(screen.getByText(/mostram Basso e MHM/)).toBeInTheDocument()
    })

    it('lists footer entries in position order, marking a partner entry and offering it no edit', async () => {
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        const user = renderPage()

        await screen.findByText('Basso')
        expect(rowNames()).toEqual(['Basso', 'MHM'])
        expect(screen.getByRole('link', { name: 'basso.example' })).toHaveAttribute('href', 'https://basso.example')
        expect(screen.getByRole('link', { name: 'basso.example' })).toHaveAttribute('target', '_blank')
        expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Parceiro · basso.example')

        await user.click(screen.getAllByRole('button', { name: 'Mais ações' })[0])
        expect(await screen.findByRole('menuitem', { name: 'Remover' })).toBeInTheDocument()
        expect(screen.queryByRole('menuitem', { name: 'Editar' })).not.toBeInTheDocument()
        expect(screen.getByRole('menuitem', { name: 'Mover para cima' })).toHaveAttribute('aria-disabled', 'true')
    })

    it('previews the footer left to right in list order, numbering each row', async () => {
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        renderPage()

        await screen.findByText('Basso')
        const preview = screen.getByTestId('footer-preview')
        expect(Array.from(preview.querySelectorAll('[data-entry-id]'), (el) => el.getAttribute('data-entry-id')))
            .toEqual(['entry-basso', 'entry-mhm'])
        expect(screen.getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual(['1', '2'])
        expect(screen.getByText(/A primeira fica à esquerda/)).toBeInTheDocument()
    })

    it('moves an entry from the menu on a phone, sending every id in the new order', async () => {
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        reorderFooterEntriesMock.mockResolvedValue([{ ...mhm, position: 0 }, { ...basso, position: 1 }])
        const user = renderPage()

        await user.click((await screen.findAllByRole('button', { name: 'Mais ações' }))[0])
        await user.click(await screen.findByRole('menuitem', { name: 'Mover para baixo' }))

        await waitFor(() => expect(reorderFooterEntriesMock).toHaveBeenCalledWith(['entry-mhm', 'entry-basso']))
        await waitFor(() => expect(rowNames()).toEqual(['MHM', 'Basso']))
    })

    it('points to the menu in the intro below sm and to the arrows from sm up', async () => {
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        renderPage()
        expect(await screen.findByText(/use o menu/)).toBeInTheDocument()
        expect(screen.queryByText(/use as setas/)).not.toBeInTheDocument()
    })

    it('names the arrows in the intro from sm up', async () => {
        atWidthSmAndUp()
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        renderPage()
        expect(await screen.findByText(/use as setas/)).toBeInTheDocument()
        expect(screen.queryByText(/use o menu/)).not.toBeInTheDocument()
    })

    it('moves an entry with its own arrows from sm up, the ends disabled', async () => {
        atWidthSmAndUp()
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        reorderFooterEntriesMock.mockResolvedValue([{ ...mhm, position: 0 }, { ...basso, position: 1 }])
        const user = renderPage()

        expect(await screen.findByRole('button', { name: 'Mover Basso para cima' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Mover MHM para baixo' })).toBeDisabled()
        await user.click(screen.getByRole('button', { name: 'Mover Basso para baixo' }))

        expect(reorderFooterEntriesMock).toHaveBeenCalledWith(['entry-mhm', 'entry-basso'])
        await waitFor(() => expect(rowNames()).toEqual(['MHM', 'Basso']))
    })

    it('restores the order and explains a reorder the list outran', async () => {
        getFooterEntriesMock.mockResolvedValue([basso, mhm])
        reorderFooterEntriesMock.mockRejectedValue(new ApiError('mismatch', 400, 'footer_order_mismatch'))
        const toastSpy = vi.spyOn(toaster, 'create')
        atWidthSmAndUp()
        const user = renderPage()

        await user.click(await screen.findByRole('button', { name: 'Mover Basso para baixo' }))

        await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
            description: 'A lista mudou em outra sessão e foi recarregada.',
        })))
        expect(rowNames()).toEqual(['Basso', 'MHM'])
        // Uma vez na montagem, outra pela lista nova após o mismatch.
        expect(getFooterEntriesMock).toHaveBeenCalledTimes(2)
    })

    it('adds a partner entry with only the partner id, offering only partners not in the footer', async () => {
        getFooterEntriesMock.mockResolvedValue([basso])
        partnersState.partners = [partner('partner-basso', 'Basso'), partner('partner-acme', 'Acme Seeds')]
        createFooterEntryMock.mockResolvedValue(entry({ id: 'entry-acme', partner_id: 'partner-acme', name: 'Acme Seeds' }))
        const user = renderPage()

        await screen.findByText('Basso')
        await user.click(screen.getByRole('button', { name: 'Adicionar empresa' }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('combobox'))
        // O listbox faz portal para fora do diálogo, que o marca aria-hidden.
        const listbox = await screen.findByRole('listbox', { hidden: true })
        expect(within(listbox).queryByRole('option', { name: 'Basso', hidden: true })).not.toBeInTheDocument()
        await user.click(within(listbox).getByRole('option', { name: 'Acme Seeds', hidden: true }))
        await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createFooterEntryMock).toHaveBeenCalledWith({ partner_id: 'partner-acme' }))
    })

    it('adds an own entry with its name, logo, plate and site', async () => {
        createFooterEntryMock.mockResolvedValue(mhm)
        const user = renderPage()

        await screen.findByText('Nenhuma empresa no rodapé')
        // O estado vazio tem o próprio botão de adicionar, ao lado da ação de criar da página.
        const [first] = screen.getAllByRole('button', { name: 'Adicionar empresa' })
        await user.click(first)
        const dialog = await screen.findByRole('dialog')
        // Não há parceiros, então o diálogo começa no formulário de entrada própria.
        await user.type(within(dialog).getByPlaceholderText('Nome da empresa'), 'MHM')
        const logo = new File(['logo-bytes'], 'mhm.png', { type: 'image/png' })
        fireEvent.change(within(dialog).getByLabelText('Logo', { selector: 'input' }), { target: { files: [logo] } })
        const site = within(dialog).getByPlaceholderText('https://empresa.com.br')
        await user.type(site, 'mhm.example')
        expect(within(dialog).queryByText('Use o endereço completo, começando com https://')).toBeNull()
        await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))
        expect(within(dialog).getByText('Use o endereço completo, começando com https://')).toBeInTheDocument()
        expect(site).toHaveFocus()
        expect(createFooterEntryMock).not.toHaveBeenCalled()

        await user.clear(site)
        await user.type(site, 'https://mhm.example')
        await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createFooterEntryMock).toHaveBeenCalledWith({
            name: 'MHM', logo, logo_plate: 'light', website_url: 'https://mhm.example',
        }))
    })

    it('clears an own entry\'s site by sending it empty', async () => {
        getFooterEntriesMock.mockResolvedValue([mhm])
        updateFooterEntryMock.mockResolvedValue({ ...mhm, website_url: null })
        const user = renderPage()

        await user.click(await screen.findByRole('button', { name: 'Mais ações' }))
        await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))
        const dialog = await screen.findByRole('dialog')
        await user.clear(within(dialog).getByDisplayValue('https://mhm.example'))
        await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

        await waitFor(() => expect(updateFooterEntryMock).toHaveBeenCalledWith('entry-mhm', {
            name: 'MHM', website_url: '', logo_plate: 'light', logo: undefined,
        }))
    })

    it('stops adding at four footer entries', async () => {
        getFooterEntriesMock.mockResolvedValue([0, 1, 2, 3].map((i) => entry({ id: `c${i}`, position: i, name: `Empresa ${i}` })))
        renderPage()

        await screen.findByText('Empresa 3')
        expect(screen.getByRole('button', { name: 'Adicionar empresa' })).toBeDisabled()
        expect(screen.getByText(/O rodapé está completo/)).toBeInTheDocument()
    })

    it('warns that removing the last entry brings back the default, then removes it', async () => {
        getFooterEntriesMock.mockResolvedValue([mhm])
        deleteFooterEntryMock.mockResolvedValue(undefined)
        const user = renderPage()

        await user.click(await screen.findByRole('button', { name: 'Mais ações' }))
        await user.click(await screen.findByRole('menuitem', { name: 'Remover' }))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText(/volta a mostrar Basso e MHM/)).toBeInTheDocument()
        getFooterEntriesMock.mockResolvedValue([])
        await user.click(within(dialog).getByRole('button', { name: 'Remover' }))

        await waitFor(() => expect(deleteFooterEntryMock).toHaveBeenCalledWith('entry-mhm'))
        expect(await screen.findByText('Nenhuma empresa no rodapé')).toBeInTheDocument()
    })
})
