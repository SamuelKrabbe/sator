import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, userEvent, waitFor } from '@/test/utils'
import { PartnerBrandFormDialog } from './PartnerBrandFormDialog'
import { clearImageCache } from '@/lib/imageCache'
import type { PartnerBrand, PartnerResponse } from '@/features/partners'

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

const BRAND: PartnerBrand = {
    id: '44444444-4444-4444-8444-444444444444',
    partner_id: PARTNER.id,
    name: 'Golden',
    code: '5555',
    logo_image_id: '55555555-5555-4555-8555-555555555555',
    logo_plate: 'dark',
    can_sell_brs: false,
    is_default_brs_brand: false,
    active_sessions: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
}

function setup(overrides: Partial<React.ComponentProps<typeof PartnerBrandFormDialog>> = {}) {
    const onSubmit = vi.fn().mockResolvedValue(undefined)
    const props = {
        open: true,
        partners: [PARTNER],
        defaultPartnerId: PARTNER.id,
        onClose: vi.fn(),
        onChange: vi.fn(),
        onSubmit,
        onSuggestCode: vi.fn().mockResolvedValue('5555'),
        onGetDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
        ...overrides,
    }
    render(<PartnerBrandFormDialog {...props} />)
    return { onSubmit, user: userEvent.setup() }
}

function logoFile() {
    return new File(['not-really-a-png'], 'logo.png', { type: 'image/png' })
}

describe('PartnerBrandFormDialog logo plate', () => {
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
