import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import { PageHeaderProvider, PAGE_ACTIONS_SLOT_ID } from '@/components/layout/PageHeaderContext'
import { toaster } from '@/components/ui'
import { ApiError } from '@/lib/api'
import type { PartnerResponse } from '@/features/partners'
import { fireEvent, render, screen, userEvent, waitFor, within } from '@/test/utils'
import type { Credit } from '../types'
import { CreditsPage } from './CreditsPage'

const { getCreditsMock, createCreditMock, updateCreditMock, deleteCreditMock, reorderCreditsMock, partnersState } = vi.hoisted(() => ({
    getCreditsMock: vi.fn(),
    createCreditMock: vi.fn(),
    updateCreditMock: vi.fn(),
    deleteCreditMock: vi.fn(),
    reorderCreditsMock: vi.fn(),
    partnersState: { partners: [] as PartnerResponse[] },
}))

vi.mock('@/features/credits/api', () => ({
    getCredits: getCreditsMock,
    createCredit: createCreditMock,
    updateCredit: updateCreditMock,
    deleteCredit: deleteCreditMock,
    reorderCredits: reorderCreditsMock,
}))
vi.mock('@/features/partners', () => ({ usePartners: () => partnersState }))
vi.mock('@/features/images/api', () => ({
    getImageURL: vi.fn().mockResolvedValue({ url: '', expires_at: '' }),
    getImageURLs: vi.fn().mockResolvedValue({}),
}))

function credit(overrides: Partial<Credit> = {}): Credit {
    return {
        id: 'credit-1',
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

const basso = credit({ id: 'credit-basso', partner_id: 'partner-basso', name: 'Basso', website_url: 'https://basso.example' })
const mhm = credit({ id: 'credit-mhm', position: 1 })

function renderPage() {
    const user = userEvent.setup()
    render(
        <MemoryRouter>
            <PageHeaderProvider>
                <div id={PAGE_ACTIONS_SLOT_ID} />
                <CreditsPage />
            </PageHeaderProvider>
        </MemoryRouter>,
    )
    return user
}

function rowNames(): string[] {
    // \D skips the row's position number.
    return screen.getAllByRole('listitem').map((li) => within(li).getAllByText(/\D/)[0].textContent ?? '')
}

// The setup stubs matchMedia to never match, which is the phone layout.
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
    getCreditsMock.mockResolvedValue([])
})

describe('CreditsPage', () => {
    it('says the app falls back to Basso and MHM while the list is empty', async () => {
        renderPage()
        expect(await screen.findByText('Nenhum crédito cadastrado')).toBeInTheDocument()
        expect(screen.getByText(/mostram Basso e MHM/)).toBeInTheDocument()
    })

    it('lists credits in position order, marking a partner credit and offering it no edit', async () => {
        getCreditsMock.mockResolvedValue([basso, mhm])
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
        getCreditsMock.mockResolvedValue([basso, mhm])
        renderPage()

        await screen.findByText('Basso')
        const preview = screen.getByTestId('credits-preview')
        expect(Array.from(preview.querySelectorAll('[data-credit-id]'), (el) => el.getAttribute('data-credit-id')))
            .toEqual(['credit-basso', 'credit-mhm'])
        expect(screen.getAllByRole('listitem').map((li) => li.firstElementChild?.textContent)).toEqual(['1', '2'])
        expect(screen.getByText(/O primeiro fica à esquerda/)).toBeInTheDocument()
    })

    it('moves a credit from the menu on a phone, sending every id in the new order', async () => {
        getCreditsMock.mockResolvedValue([basso, mhm])
        reorderCreditsMock.mockResolvedValue([{ ...mhm, position: 0 }, { ...basso, position: 1 }])
        const user = renderPage()

        await user.click((await screen.findAllByRole('button', { name: 'Mais ações' }))[0])
        await user.click(await screen.findByRole('menuitem', { name: 'Mover para baixo' }))

        expect(reorderCreditsMock).toHaveBeenCalledWith(['credit-mhm', 'credit-basso'])
        await waitFor(() => expect(rowNames()).toEqual(['MHM', 'Basso']))
    })

    it('moves a credit with its own arrows from sm up, the ends disabled', async () => {
        atWidthSmAndUp()
        getCreditsMock.mockResolvedValue([basso, mhm])
        reorderCreditsMock.mockResolvedValue([{ ...mhm, position: 0 }, { ...basso, position: 1 }])
        const user = renderPage()

        expect(await screen.findByRole('button', { name: 'Mover Basso para cima' })).toBeDisabled()
        expect(screen.getByRole('button', { name: 'Mover MHM para baixo' })).toBeDisabled()
        await user.click(screen.getByRole('button', { name: 'Mover Basso para baixo' }))

        expect(reorderCreditsMock).toHaveBeenCalledWith(['credit-mhm', 'credit-basso'])
        await waitFor(() => expect(rowNames()).toEqual(['MHM', 'Basso']))
    })

    it('restores the order and explains a reorder the list outran', async () => {
        getCreditsMock.mockResolvedValue([basso, mhm])
        reorderCreditsMock.mockRejectedValue(new ApiError('mismatch', 400, 'credits_order_mismatch'))
        const toastSpy = vi.spyOn(toaster, 'create')
        atWidthSmAndUp()
        const user = renderPage()

        await user.click(await screen.findByRole('button', { name: 'Mover Basso para baixo' }))

        await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({
            description: 'A lista mudou em outra sessão e foi recarregada.',
        })))
        expect(rowNames()).toEqual(['Basso', 'MHM'])
        // Once on mount, once for the fresh list after the mismatch.
        expect(getCreditsMock).toHaveBeenCalledTimes(2)
    })

    it('adds a partner credit with only the partner id, offering only uncredited partners', async () => {
        getCreditsMock.mockResolvedValue([basso])
        partnersState.partners = [partner('partner-basso', 'Basso'), partner('partner-acme', 'Acme Seeds')]
        createCreditMock.mockResolvedValue(credit({ id: 'credit-acme', partner_id: 'partner-acme', name: 'Acme Seeds' }))
        const user = renderPage()

        await screen.findByText('Basso')
        await user.click(screen.getByRole('button', { name: 'Adicionar crédito' }))
        const dialog = await screen.findByRole('dialog')
        await user.click(within(dialog).getByRole('combobox'))
        // The listbox portals outside the dialog, which marks it aria-hidden.
        const listbox = await screen.findByRole('listbox', { hidden: true })
        expect(within(listbox).queryByRole('option', { name: 'Basso', hidden: true })).not.toBeInTheDocument()
        await user.click(within(listbox).getByRole('option', { name: 'Acme Seeds', hidden: true }))
        await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createCreditMock).toHaveBeenCalledWith({ partner_id: 'partner-acme' }))
    })

    it('adds an own credit with its name, logo, plate and site', async () => {
        createCreditMock.mockResolvedValue(mhm)
        const user = renderPage()

        await screen.findByText('Nenhum crédito cadastrado')
        const slot = document.getElementById(PAGE_ACTIONS_SLOT_ID)!
        await user.click(within(slot).getByRole('button', { name: 'Adicionar crédito' }))
        const dialog = await screen.findByRole('dialog')
        // No partners exist, so the dialog starts on the own-entry form.
        await user.type(within(dialog).getByPlaceholderText('Nome da empresa'), 'MHM')
        const logo = new File(['logo-bytes'], 'mhm.png', { type: 'image/png' })
        fireEvent.change(within(dialog).getByLabelText('Logo', { selector: 'input' }), { target: { files: [logo] } })
        const site = within(dialog).getByPlaceholderText('https://empresa.com.br')
        await user.type(site, 'mhm.example')
        expect(within(dialog).getByText('Use o endereço completo, começando com https://')).toBeInTheDocument()
        expect(within(dialog).getByRole('button', { name: 'Adicionar' })).toBeDisabled()

        await user.clear(site)
        await user.type(site, 'https://mhm.example')
        await user.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createCreditMock).toHaveBeenCalledWith({
            name: 'MHM', logo, logo_plate: 'light', website_url: 'https://mhm.example',
        }))
    })

    it('clears an own credit\'s site by sending it empty', async () => {
        getCreditsMock.mockResolvedValue([mhm])
        updateCreditMock.mockResolvedValue({ ...mhm, website_url: null })
        const user = renderPage()

        await user.click(await screen.findByRole('button', { name: 'Mais ações' }))
        await user.click(await screen.findByRole('menuitem', { name: 'Editar' }))
        const dialog = await screen.findByRole('dialog')
        await user.clear(within(dialog).getByDisplayValue('https://mhm.example'))
        await user.click(within(dialog).getByRole('button', { name: 'Salvar' }))

        await waitFor(() => expect(updateCreditMock).toHaveBeenCalledWith('credit-mhm', {
            name: 'MHM', website_url: '', logo_plate: 'light', logo: undefined,
        }))
    })

    it('stops adding at four credits', async () => {
        getCreditsMock.mockResolvedValue([0, 1, 2, 3].map((i) => credit({ id: `c${i}`, position: i, name: `Crédito ${i}` })))
        renderPage()

        await screen.findByText('Crédito 3')
        expect(screen.getByRole('button', { name: 'Adicionar crédito' })).toBeDisabled()
        expect(screen.getByText(/O rodapé está completo/)).toBeInTheDocument()
    })

    it('warns that removing the last credit brings back the default, then removes it', async () => {
        getCreditsMock.mockResolvedValue([mhm])
        deleteCreditMock.mockResolvedValue(undefined)
        const user = renderPage()

        await user.click(await screen.findByRole('button', { name: 'Mais ações' }))
        await user.click(await screen.findByRole('menuitem', { name: 'Remover' }))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText(/volta a mostrar Basso e MHM/)).toBeInTheDocument()
        getCreditsMock.mockResolvedValue([])
        await user.click(within(dialog).getByRole('button', { name: 'Remover' }))

        await waitFor(() => expect(deleteCreditMock).toHaveBeenCalledWith('credit-mhm'))
        expect(await screen.findByText('Nenhum crédito cadastrado')).toBeInTheDocument()
    })
})
