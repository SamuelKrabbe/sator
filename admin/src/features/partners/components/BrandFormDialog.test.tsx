import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, userEvent, waitFor, fireEvent } from '@/test/utils'
import { BrandFormDialog } from './BrandFormDialog'
import { clearImageCache } from '@/lib/imageCache'
import type { Brand, PartnerResponse } from '@/features/partners'

// Edit mode resolves the stored logo through a presigned URL; the global stub
// answers 503, and without a URL there is no artwork and so no plate field.
function stubImageURL() {
    globalThis.fetch = vi.fn(() =>
        Promise.resolve(
            new Response(
                JSON.stringify({
                    url: 'https://example.test/logo.png',
                    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
                }),
                { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
        ),
    ) as unknown as typeof fetch
}

afterEach(() => {
    clearImageCache()
    vi.restoreAllMocks()
})

const PARTNER: PartnerResponse = {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Germano',
    slug: 'germano',
    logo_image_id: '33333333-3333-4333-8333-333333333333',
    logo_plate: 'light',
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
}

const BRAND: Brand = {
    id: '44444444-4444-4444-8444-444444444444',
    partner_id: PARTNER.id,
    name: 'Golden',
    logo_image_id: '55555555-5555-4555-8555-555555555555',
    logo_plate: 'dark',
    can_sell_brs: false,
    is_default_brs_brand: false,
    codes_count: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
}

function setup(overrides: Partial<React.ComponentProps<typeof BrandFormDialog>> = {}) {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const props = {
        open: true,
        partners: [PARTNER],
        defaultPartnerId: PARTNER.id,
        onClose: vi.fn(),
        onChange: vi.fn(),
        onSubmit,
        onGetDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
        ...overrides,
    }
    render(<BrandFormDialog {...props} />)
    return { onSubmit, user: userEvent.setup() }
}

function logoFile() {
    return new File(['not-really-a-png'], 'logo.png', { type: 'image/png' })
}

describe('BrandFormDialog logo plate', () => {
    // Nothing to judge before a file is picked, and a light/dark choice with no
    // artwork on screen is the blind guess this panel exists to remove.
    it('offers no plate choice until there is a logo to look at', async () => {
        setup()

        await waitFor(() => expect(screen.getByLabelText(/nome/i)).toBeInTheDocument())
        expect(screen.queryByRole('radio', { name: /escuro/i })).not.toBeInTheDocument()
    })

    it('shows the chosen file large on its plate once it is picked', async () => {
        const { user } = setup()

        await user.upload(screen.getByTestId('brand-logo-input'), logoFile())

        expect(await screen.findByTestId('logo-preview-plate')).toBeInTheDocument()
        expect(screen.getByRole('radio', { name: /claro/i })).toBeChecked()
    })

    it('sends the picked plate with the new brand', async () => {
        const { onSubmit, user } = setup()

        await user.upload(screen.getByTestId('brand-logo-input'), logoFile())
        await user.type(screen.getByLabelText(/nome/i), 'Golden')
        await user.click(await screen.findByRole('radio', { name: /escuro/i }))
        await user.click(screen.getByRole('button', { name: /salvar|adicionar|criar/i }))

        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ logo_plate: 'dark' })),
        )
    })

    // An edit opens on the brand's own plate, or saving an unrelated field would
    // quietly reset it to light.
    it('opens an existing brand on the plate it already uses', async () => {
        stubImageURL()
        setup({ brand: BRAND })

        await waitFor(() =>
            expect(screen.getByRole('radio', { name: /escuro/i })).toBeChecked(),
        )
    })
})

describe('BrandFormDialog fields', () => {
    it('has no code field: codes live on Códigos', async () => {
        setup()
        await waitFor(() => expect(screen.getByLabelText(/nome/i)).toBeInTheDocument())
        expect(screen.queryByPlaceholderText('0000')).toBeNull()
    })

    // A brand can change hands; every code that sells it stays as it is.
    it('lets staff move an existing brand to another owner', async () => {
        stubImageURL()
        const { onSubmit, user } = setup({
            brand: BRAND,
            partners: [PARTNER, { ...PARTNER, id: '66666666-6666-4666-8666-666666666666', name: 'Basso', slug: 'basso' }],
        })
        const selects = document.querySelectorAll('select')
        const ownerSelect = selects[selects.length - 1] as HTMLSelectElement
        await waitFor(() => expect(ownerSelect).not.toBeDisabled())
        fireEvent.change(ownerSelect, { target: { value: '66666666-6666-4666-8666-666666666666' } })
        await user.click(screen.getByRole('button', { name: /salvar/i }))
        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ partner_id: '66666666-6666-4666-8666-666666666666' })),
        )
    })
})

// The dialog's snapshot is stale by submit time; a flag it did not touch must stay
// out of the payload or it overwrites another admin's change.
describe('BrandFormDialog BRS flags on edit', () => {
    const LICENSED = { ...BRAND, can_sell_brs: true, is_default_brs_brand: true }

    it('omits both flags when only the name changed', async () => {
        stubImageURL()
        const { onSubmit, user } = setup({ brand: LICENSED })
        const name = await screen.findByLabelText(/nome/i)
        await user.clear(name)
        await user.type(name, 'Golden 2')
        await user.click(screen.getByRole('button', { name: /salvar/i }))

        await waitFor(() => expect(onSubmit).toHaveBeenCalled())
        const sent = onSubmit.mock.calls[0][0]
        expect(sent.name).toBe('Golden 2')
        expect(sent).not.toHaveProperty('can_sell_brs')
        expect(sent).not.toHaveProperty('is_default_brs_brand')
    })

    it('sends both flags when the licence is revoked, since that also drops the default', async () => {
        stubImageURL()
        const { onSubmit, user } = setup({ brand: LICENSED })
        await user.click(await screen.findByRole('checkbox', { name: /pode vender/i, hidden: true }))
        await user.click(screen.getByRole('button', { name: /salvar/i }))

        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ can_sell_brs: false, is_default_brs_brand: false }),
            ),
        )
    })

    it('sends both flags for a new brand', async () => {
        const { onSubmit, user } = setup()
        await user.type(await screen.findByLabelText(/nome/i), 'Novo')
        const input = document.querySelector('input[type="file"]') as HTMLInputElement
        fireEvent.change(input, { target: { files: [logoFile()] } })
        await user.click(screen.getByRole('button', { name: /adicionar|salvar|criar/i }))

        await waitFor(() =>
            expect(onSubmit).toHaveBeenCalledWith(
                expect.objectContaining({ can_sell_brs: false, is_default_brs_brand: false }),
            ),
        )
    })
})

describe('BrandFormDialog failed save', () => {
    // The grid has already toasted and rethrows; a rejection the dialog does not
    // catch reaches the window as an unhandled rejection.
    it('stays open with the input intact when the save rejects', async () => {
        const onSubmit = vi.fn().mockRejectedValue(new Error('boom'))
        const { onClose, onChange, user } = setupWithSpies({ brand: BRAND, onSubmit })
        const name = (await screen.findByDisplayValue('Golden')) as HTMLInputElement

        fireEvent.change(name, { target: { value: 'Golden 2' } })
        await user.click(screen.getByRole('button', { name: 'Salvar' }))

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar' })).not.toHaveAttribute('data-loading'))
        expect(onClose).not.toHaveBeenCalled()
        expect(onChange).not.toHaveBeenCalled()
        expect(name).toHaveValue('Golden 2')
    })
})

function setupWithSpies(overrides: Partial<React.ComponentProps<typeof BrandFormDialog>>) {
    const onClose = vi.fn()
    const onChange = vi.fn()
    const { user } = setup({ onClose, onChange, ...overrides })
    return { onClose, onChange, user }
}
