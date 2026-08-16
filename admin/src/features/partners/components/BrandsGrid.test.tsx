import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { PartnerResponse, PartnerBrand } from '@/features/partners'
import { screen, userEvent, waitFor, fireEvent, within, loginAs, acceptLegalTerms } from '@/test/utils'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getAllPartnerBrandsMock,
    createPartnerBrandMock,
    updatePartnerBrandMock,
    deletePartnerBrandMock,
    suggestPartnerBrandCodeMock,
    getCultivarsWithDetailsMock,
    getUsersMock,
    getImageURLsMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getAllPartnerBrandsMock: vi.fn(),
    createPartnerBrandMock: vi.fn(),
    updatePartnerBrandMock: vi.fn(),
    deletePartnerBrandMock: vi.fn(),
    suggestPartnerBrandCodeMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getUsersMock: vi.fn(),
    getImageURLsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    getMe: getMeMock,
}))

vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getPartnerByID: vi.fn(),
    createPartner: vi.fn(),
    updatePartner: vi.fn(),
    deletePartner: vi.fn(),
    getPartnerBrandByID: vi.fn(),
    getAllPartnerBrands: getAllPartnerBrandsMock,
    createPartnerBrand: createPartnerBrandMock,
    updatePartnerBrand: updatePartnerBrandMock,
    deletePartnerBrand: deletePartnerBrandMock,
    suggestPartnerBrandCode: suggestPartnerBrandCodeMock,
    getDefaultBrsBrandInfo: vi.fn().mockResolvedValue(null),
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))
vi.mock('@/features/images/api', () => ({
    getImageURL: vi.fn(),
    getImageURLs: getImageURLsMock,
}))

function authUser(): AuthUserResponse {
    return {
        id: 'user-1',
        email: 'owner@example.com',
        name: 'Owner',
        is_superuser: true,
        avatar_image_id: '',
        created_at: '',
    }
}

function partner(overrides: Partial<PartnerResponse> = {}): PartnerResponse {
    return {
        id: 'partner-1',
        name: 'Acme Seeds',
        slug: 'acme-seeds',
        logo_image_id: '',
        website_url: '',
        description: '',
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        metadata: { brandsCount: 0 },
        ...overrides,
    }
}

function brand(overrides: Partial<PartnerBrand> = {}): PartnerBrand {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        name: 'Nova Safra',
        logo_image_id: '',
        code: '1234',
        can_sell_brs: false,
        is_default_brs_brand: false,
        active_sessions: 0,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        ...overrides,
    }
}

let serverPartners: PartnerResponse[] = []
let serverBrands: PartnerBrand[] = []

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    serverPartners = []
    serverBrands = []
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockImplementation(async () => serverPartners)
    getAllPartnerBrandsMock.mockImplementation(async () => serverBrands)
    getImageURLsMock.mockResolvedValue({})
    // PartnerBrandFormDialog unconditionally calls onSuggestCode().then(...)
    // the instant it opens in create mode — a bare, unconfigured vi.fn()
    // returns undefined instead of a Promise there, which crashes with
    // "Cannot read properties of undefined (reading 'then')" the moment the
    // create test opens the dialog.
    suggestPartnerBrandCodeMock.mockResolvedValue('0000')
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])

    // This suite exercises search/filter/create flows, not the header's
    // compact-width layout (HeaderActionOverlay.test.tsx owns that) — stub
    // `matchMedia` wide so the search box, partner filter and add-button
    // label render inline like they do at `md` and up.
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: () => { },
        removeListener: () => { },
        addEventListener: () => { },
        removeEventListener: () => { },
        dispatchEvent: () => false,
    }))
})

/**
 * Logs in through the real SignIn form, then navigates to /brands via
 * MobileNav's icon-only link (found by href — same technique
 * CultivarsTable.test.tsx uses for /cultivars). MobileNav isn't mounted yet
 * the instant loginAs() resolves, so the href lookup retries.
 */
async function loginAndGoToBrands() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const brandsLink = await waitFor(() => {
        const el = document.querySelector('a[href="/brands"]')
        if (!el) throw new Error('brands nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(brandsLink)

    // The page's own heading moved into the top app bar (a <Text>, not a
    // heading role) — scope to the <header> (implicit "banner" role) since
    // "Brands" also appears as the MobileNav link's own label.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Marcas')).toBeInTheDocument(),
    )

    return { container, testUser }
}

describe('BrandsGrid flow', () => {
    it('renders an empty brands grid after login', async () => {
        acceptLegalTerms()
        await loginAndGoToBrands()

        expect(await screen.findByText('Nenhuma marca encontrada.')).toBeInTheDocument()
    })

    it('shows the active-session count for each brand', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111', active_sessions: 3 }),
            brand({ id: 'brand-2', partner_id: 'partner-1', name: 'Ponto Alto', code: '2222', active_sessions: 0 }),
            brand({ id: 'brand-3', partner_id: 'partner-1', name: 'Casa da Roça', code: '3333', active_sessions: 1 }),
        ]

        await loginAndGoToBrands()

        await screen.findByText('Nova Safra')
        expect(screen.getByText('3 sessões ativas')).toBeInTheDocument()
        expect(screen.getByText('0 sessões ativas')).toBeInTheDocument()
        // Singular, not "1 sessões ativas".
        expect(screen.getByText('1 sessão ativa')).toBeInTheDocument()
    })

    it('filters the grid by partner name via search', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]

        const { testUser } = await loginAndGoToBrands()

        await screen.findByText('Nova Safra')
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()

        await testUser.type(screen.getByPlaceholderText('Buscar marca ou parceiro...'), 'Green Fields')

        await waitFor(() => expect(screen.queryByText('Nova Safra')).not.toBeInTheDocument())
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()
    })

    it('narrows the grid via the partner filter dropdown', async () => {
        acceptLegalTerms()
        serverPartners = [partner(), partner({ id: 'partner-2', name: 'Green Fields', slug: 'green-fields' })]
        serverBrands = [
            brand({ id: 'brand-1', partner_id: 'partner-1', name: 'Nova Safra', code: '1111' }),
            brand({ id: 'brand-2', partner_id: 'partner-2', name: 'Ponto Alto', code: '2222' }),
        ]

        const { container } = await loginAndGoToBrands()

        await screen.findByText('Nova Safra')

        // Only the grid's own filter dropdown exists at this point (the
        // create/edit dialog isn't open), so a plain `select` lookup is
        // unambiguous — see the note in the create/update/delete test below
        // for why the dialog's own picker later needs a different lookup
        // once the dialog is open and a second `<select>` exists.
        const filterSelect = container.querySelector('select') as HTMLSelectElement
        fireEvent.change(filterSelect, { target: { value: 'partner-2' } })

        await waitFor(() => expect(screen.queryByText('Nova Safra')).not.toBeInTheDocument())
        expect(screen.getByText('Ponto Alto')).toBeInTheDocument()
    })

    it('runs a full create -> update -> delete cycle on a brand, requiring a partner to be picked', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]

        const created = brand()
        createPartnerBrandMock.mockImplementation(async () => {
            serverBrands = [...serverBrands, created]
            return created
        })

        const { container, testUser } = await loginAndGoToBrands()

        await screen.findByText('Nenhuma marca encontrada.')

        // --- Create ---
        await testUser.click(screen.getByText('Adicionar marca').closest('button') as HTMLButtonElement)

        // Every field in the dialog (including the partner picker) is
        // wrapped in a `Skeleton` that only renders its children once
        // onSuggestCode() resolves — querying for `<select>` elements before
        // that settles would only find the grid's own filter dropdown.
        // Waiting on the name input (also skeleton-gated) first guarantees
        // the dialog's picker is mounted too.
        const nameInput = await screen.findByPlaceholderText('Nome da marca')

        // The dialog's own partner picker is a second `<select>` layered on
        // top of the grid's still-mounted filter dropdown — both would
        // otherwise resolve to the same accessible name ("Partner"), so grab
        // the last `<select>` in DOM order (the one the dialog just added)
        // rather than querying by role/name.
        const selects = container.querySelectorAll('select')
        const dialogPartnerSelect = selects[selects.length - 1] as HTMLSelectElement

        // Submit is disabled until a partner is picked, even with every other
        // field filled in — this is the whole point of the picker.
        fireEvent.change(dialogPartnerSelect, { target: { value: 'partner-1' } })

        await testUser.type(nameInput, created.name)

        const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement
        const logoFile = new File(['logo-bytes'], 'logo.png', { type: 'image/png' })
        fireEvent.change(fileInput, { target: { files: [logoFile] } })

        const codeInput = screen.getByPlaceholderText('0000')
        fireEvent.change(codeInput, { target: { value: created.code } })

        await testUser.click(screen.getByRole('button', { name: 'Adicionar' }))

        expect(await screen.findByText(created.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(createPartnerBrandMock).toHaveBeenCalledWith(
                'partner-1',
                expect.objectContaining({ name: created.name, code: created.code, logo: logoFile }),
            ),
        )

        // --- Update ---
        const updated = { ...created, name: 'Nova Safra Renamed' }
        updatePartnerBrandMock.mockImplementation(async () => {
            serverBrands = serverBrands.map((b) => (b.id === created.id ? updated : b))
            return updated
        })

        await testUser.click(screen.getByRole('button', { name: 'Editar marca' }))

        const editNameInput = await screen.findByDisplayValue(created.name)
        await testUser.clear(editNameInput)
        await testUser.type(editNameInput, updated.name)
        await testUser.click(screen.getByRole('button', { name: 'Salvar' }))

        expect(await screen.findByText(updated.name)).toBeInTheDocument()
        await waitFor(() =>
            expect(updatePartnerBrandMock).toHaveBeenCalledWith(
                created.id,
                expect.objectContaining({ name: updated.name }),
            ),
        )

        // --- Delete ---
        deletePartnerBrandMock.mockImplementation(async () => {
            serverBrands = serverBrands.filter((b) => b.id !== created.id)
        })

        const trashButton = Array.from(container.querySelectorAll('button')).find(
            (btn) => !btn.getAttribute('aria-label') && btn.textContent?.trim() === '',
        ) as HTMLButtonElement
        expect(trashButton).toBeTruthy()

        await testUser.click(trashButton)
        expect(await screen.findByRole('button', { name: 'Confirmar' })).toBeInTheDocument()
        await testUser.click(screen.getByRole('button', { name: 'Confirmar' }))

        await waitFor(() => expect(deletePartnerBrandMock).toHaveBeenCalledWith(created.id))
        expect(await screen.findByText('Nenhuma marca encontrada.')).toBeInTheDocument()
    })

    it('puts uploaded brand art on the shared plate role rather than a hardcoded grey', async () => {
        acceptLegalTerms()
        serverPartners = [partner()]
        serverBrands = [brand({ logo_image_id: 'logo-1' })]
        getImageURLsMock.mockResolvedValue({
            'logo-1': { url: 'https://example.com/logo-1.png', expires_at: '2099-01-01T00:00:00Z' },
        })

        await loginAndGoToBrands()

        const plate = await screen.findByTestId('brand-logo-plate')
        // Chakra resolves the `logoPlate` role to this kebab-cased CSS var —
        // read off the rendered DOM, not guessed, per theme.test.ts's colorVar
        // helper. Asserting the var (not a computed colour) is what catches a
        // regression back to a hardcoded `gray.200`.
        expect(plate).toHaveStyle({ background: 'var(--chakra-colors-logo-plate)' })
    })
})
