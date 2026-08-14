import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthUserResponse } from '@/features/users'
import type { CultivarResponse } from '@/features/cultivars'
import { screen, waitFor, within, loginAs, acceptLegalTerms, userEvent, fireEvent } from '@/test/utils'
import { pt } from '@/i18n/translations/pt'

const {
    loginMock,
    getMeMock,
    getPartnersMock,
    getUsersMock,
    getCultivarsWithDetailsMock,
    getCultivarSpeciesMock,
    createCultivarMock,
    updateCultivarMock,
    deleteCultivarMock,
} = vi.hoisted(() => ({
    loginMock: vi.fn(),
    getMeMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getUsersMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getCultivarSpeciesMock: vi.fn(),
    createCultivarMock: vi.fn(),
    updateCultivarMock: vi.fn(),
    deleteCultivarMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    // AuthProvider calls getMe() on mount AND on every route change (not
    // just once), so this must stay resolvable across the whole test, not
    // consumed by a single mockResolvedValueOnce.
    getMe: getMeMock,
}))

// PartnersProvider/CultivarsProvider/UsersProvider all bootstrap-sync as soon
// as isAuthenticated flips true, regardless of which route is rendered —
// each of these three must be mocked for any authenticated render.
vi.mock('@/features/partners/api', () => ({
    getPartners: getPartnersMock,
    getAllPartnerBrands: vi.fn().mockResolvedValue([]),
}))
vi.mock('@/features/users/api', () => ({
    getUsers: getUsersMock,
}))
vi.mock('@/features/cultivars/api', () => ({
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
    getCultivarSpecies: getCultivarSpeciesMock,
    createCultivar: createCultivarMock,
    updateCultivar: updateCultivarMock,
    deleteCultivar: deleteCultivarMock,
    createCultivarDetails: vi.fn(),
    updateCultivarDetails: vi.fn(),
    deleteCultivarDetails: vi.fn(),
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

function cultivar(overrides: Partial<CultivarResponse> = {}): CultivarResponse {
    return {
        id: 'cult-1',
        name: 'Xaraes',
        created_by: 'user-1',
        updated_by: 'user-1',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        is_brs: false,
        species: null,
        species_genus: null,
        species_label: null,
        ...overrides,
    }
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    getMeMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
    getUsersMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getCultivarSpeciesMock.mockResolvedValue([])
})

/**
 * HeaderActionOverlay collapses the search/filter controls behind an
 * icon trigger below `md` (src/test/setup.ts stubs matchMedia to
 * matches:false, i.e. always-narrow by default) — the genus filter and
 * search box would otherwise never mount. Mirrors HeaderActionOverlay's
 * own `mockWide` test helper.
 */
function mockWide() {
    return vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    } as unknown as MediaQueryList))
}

/**
 * Logs in through the real SignIn form, then navigates to /cultivars via
 * MobileNav's icon-only link (found by href — same technique SignIn.test.tsx
 * uses for the /profile link, since Sidebar's equivalent items are plain
 * onClick buttons with no href to target). MobileNav isn't mounted yet the
 * instant loginAs() resolves, so the href lookup must retry (throw-on-miss)
 * rather than accept a one-shot null from querySelector.
 */
async function loginAndGoToCultivars() {
    loginMock.mockResolvedValue(authUser())
    getMeMock.mockResolvedValueOnce(null)
    getMeMock.mockResolvedValue(authUser())

    const { container } = await loginAs('owner@example.com', 'password')

    const testUser = userEvent.setup()
    const cultivarsLink = await waitFor(() => {
        const el = document.querySelector('a[href="/cultivars"]')
        if (!el) throw new Error('cultivars nav link not mounted yet')
        return el as HTMLAnchorElement
    })
    fireEvent.click(cultivarsLink)

    // The page's own heading moved into the top app bar (a <Text>, not a
    // heading role) — scope to the <header> (implicit "banner" role) since
    // "Cultivars" also appears as the MobileNav link's own label.
    await waitFor(() =>
        expect(within(screen.getByRole('banner')).getByText('Cultivares')).toBeInTheDocument(),
    )

    return { container, testUser }
}

/**
 * CultivarsTable renders BOTH the mobile card list and the desktop table
 * unconditionally — the split is done with Chakra responsive `display`
 * props (CSS media queries), which jsdom doesn't evaluate, so both stay in
 * the DOM at once at jsdom's viewport-less default. Every row/cell/button
 * assertion below is scoped to the `table` role to avoid ambiguous
 * duplicate-match errors from the mobile card copy.
 */
function getTable() {
    return screen.getByRole('table', { hidden: true })
}

describe('CultivarsTable flow', () => {
    it('renders the table with the seeded cultivars', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue([{ ...cultivar(), details: null }])

        await loginAndGoToCultivars()

        // usePageHeader fires on mount, before the bootstrap fetch resolves,
        // so the header title (awaited above) no longer implies the table
        // itself has replaced the LoadingState skeleton yet.
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Xaraes')).toBeInTheDocument())
    })

    it('shows the empty state when there are no cultivars', async () => {
        acceptLegalTerms()

        await loginAndGoToCultivars()

        // usePageHeader fires on mount, before the bootstrap fetch resolves,
        // so the header title (awaited above) no longer implies the
        // LoadingState skeleton has been replaced by the empty state yet.
        // Empty renders a single EmptyState instead of a table, so this
        // can't be scoped through getTable() like the non-empty cases.
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())
    })

    it('renders exactly one empty state when no cultivars match', async () => {
        acceptLegalTerms()

        await loginAndGoToCultivars()

        expect(await screen.findAllByText(pt.cultivars.emptyState)).toHaveLength(1)
    })

    it('runs a full create -> update -> delete cycle', async () => {
        acceptLegalTerms()
        const { container, testUser } = await loginAndGoToCultivars()

        // No table while the list is empty — collapsing the mobile/desktop
        // empty states onto one EmptyState means there is nothing to scope
        // a `within(table)` query to yet.
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())

        // ---- CREATE ----
        const created = cultivar({ id: 'cult-new', name: 'Marandu' })
        createCultivarMock.mockResolvedValue(created)

        // The "Add cultivar" label is wrapped in a Box with
        // display={{ base: "none", sm: "inline" }} — jsdom never matches the
        // `sm` media-query override, so the unconditional `base: "none"`
        // sticks and the button's accessible name resolves to "" (icon-only
        // for accname purposes). Locate it by its (still present) text
        // content instead of accessible role name.
        const addButton = screen.getByText('Adicionar cultivar').closest('button') as HTMLButtonElement
        await testUser.click(addButton)

        // Scoped to `container`, not the whole document: the BRS info
        // ToggleTip's popover portals to document.body and also carries
        // role="dialog", so an unscoped query matches more than one element.
        const dialog = await waitFor(() => within(container).getByRole('dialog', { hidden: true }))
        await testUser.type(within(dialog).getByPlaceholderText('Nome da cultivar'), 'Marandu')
        await testUser.click(within(dialog).getByRole('button', { name: 'Adicionar' }))

        await waitFor(() => expect(createCultivarMock).toHaveBeenCalledWith({
            name: 'Marandu',
            is_brs: false,
        }))
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Marandu')).toBeInTheDocument())

        // ---- UPDATE ----
        const updated = { ...created, name: 'Marandu Atualizada' }
        updateCultivarMock.mockResolvedValue(updated)

        const row = within(table).getByText('Marandu').closest('tr') as HTMLTableRowElement
        // Every descendant of the (CSS display:none-in-jsdom) table needs
        // `hidden: true` on role queries too, not just the top-level table
        // lookup — role-query visibility exclusion is inherited from
        // ancestors, not just checked on the queried element itself.
        await testUser.click(within(row).getByRole('button', { name: 'Editar', hidden: true }))

        const editDialog = await waitFor(() => within(container).getByRole('dialog', { hidden: true }))
        const nameInput = within(editDialog).getByPlaceholderText('Nome da cultivar') as HTMLInputElement
        await waitFor(() => expect(nameInput.value).toBe('Marandu'))
        await testUser.clear(nameInput)
        await testUser.type(nameInput, 'Marandu Atualizada')
        await testUser.click(within(editDialog).getByRole('button', { name: 'Salvar' }))

        await waitFor(() => expect(updateCultivarMock).toHaveBeenCalledWith('cult-new', {
            name: 'Marandu Atualizada',
            is_brs: false,
        }))
        await waitFor(() => expect(within(table).getByText('Marandu Atualizada')).toBeInTheDocument())
        expect(within(table).queryByText('Marandu')).not.toBeInTheDocument()

        // ---- DELETE ----
        deleteCultivarMock.mockResolvedValue(undefined)

        const updatedRow = within(table).getByText('Marandu Atualizada').closest('tr') as HTMLTableRowElement
        // The delete control is an icon-only, unnamed trash button that
        // flips in place to a "Confirm" text button on first click
        // (handleDeleteClick toggles local `deletingId` state); the second
        // click on that same button fires the actual delete. There is no
        // separate confirm dialog/modal.
        const trashButton = within(updatedRow).getByRole('button', { name: '', hidden: true })
        await testUser.click(trashButton)
        const confirmButton = await waitFor(() =>
            within(updatedRow).getByRole('button', { name: 'Confirmar', hidden: true }),
        )
        await testUser.click(confirmButton)

        await waitFor(() => expect(deleteCultivarMock).toHaveBeenCalledWith('cult-new'))
        // Back to zero cultivars: the table unmounts in favour of the single
        // EmptyState, so this assertion is unscoped rather than `within(table)`.
        await waitFor(() => expect(screen.getByText('Nenhuma cultivar encontrada.')).toBeInTheDocument())
        expect(screen.queryByText('Marandu Atualizada')).not.toBeInTheDocument()
    })
})

const SPECIES_FIXTURE = [
    { value: 'Urochloa brizantha', genus: 'Brachiaria', label: 'Brachiaria brizantha' },
    { value: 'Urochloa decumbens', genus: 'Brachiaria', label: 'Brachiaria decumbens' },
    { value: 'Megathyrsus maximus', genus: 'Panicum', label: 'Panicum maximum' },
]

// The genus filter is a Chakra Select (custom listbox), not a native
// <select> — open the trigger and click the option, and let the listbox
// close before asserting on the table underneath.
async function pickGenus(testUser: ReturnType<typeof userEvent.setup>, genus: string) {
    await testUser.click(screen.getByRole('combobox', { name: /gênero/i }))
    await testUser.click(await screen.findByRole('option', { name: genus }))
    await waitFor(() => expect(screen.queryByRole('option', { name: genus })).not.toBeInTheDocument())
}

describe('CultivarsTable genus filter', () => {
    // HeaderActionOverlay collapses these controls behind an icon trigger
    // below `md`; force the wide branch so the select/searchbox mount
    // directly, matching how BrandsGrid's equivalent partner filter renders
    // on desktop.
    let matchMediaSpy: ReturnType<typeof mockWide>

    beforeEach(() => {
        matchMediaSpy = mockWide()
    })

    afterEach(() => {
        matchMediaSpy.mockRestore()
    })

    function threeCultivars(): CultivarResponse[] {
        return [
            cultivar({ id: '1', name: 'Marandu', species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' }),
            cultivar({ id: '2', name: 'Basilisk', species: 'Urochloa decumbens', species_genus: 'Brachiaria', species_label: 'Brachiaria decumbens' }),
            cultivar({ id: '3', name: 'Mombaça', species: 'Megathyrsus maximus', species_genus: 'Panicum', species_label: 'Panicum maximum' }),
        ]
    }

    it('filters cultivars by the displayed trade genus, not the stored binomial', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(threeCultivars().map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Marandu')).toBeInTheDocument())

        // "Brachiaria", never "Urochloa" — the stored binomial is not a
        // user-facing string; the genus dropdown is built from `species_genus`.
        await testUser.click(screen.getByRole('combobox', { name: /gênero/i }))
        expect(await screen.findByRole('option', { name: 'Brachiaria' })).toBeInTheDocument()
        expect(screen.queryByRole('option', { name: 'Urochloa' })).not.toBeInTheDocument()
        await testUser.keyboard('{Escape}')

        await pickGenus(testUser, 'Brachiaria')

        expect(within(table).getByText('Marandu')).toBeInTheDocument()
        expect(within(table).getByText('Basilisk')).toBeInTheDocument()
        expect(within(table).queryByText('Mombaça')).not.toBeInTheDocument()
    })

    it('names the species on the mobile card, not only in the desktop table', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(threeCultivars().map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        await loginAndGoToCultivars()
        await waitFor(() => expect(within(getTable()).getByText('Marandu')).toBeInTheDocument())

        // Both layouts are mounted at once and hidden by CSS, so the card has
        // to be found by its own role rather than by the text it shares.
        const card = screen.getAllByRole('button').find((el) => within(el).queryByText('Marandu'))
        expect(card).toBeDefined()
        expect(within(card!).getByText('Brachiaria brizantha (Urochloa brizantha)')).toBeInTheDocument()
    })

    it('composes the genus filter with the search box', async () => {
        acceptLegalTerms()
        getCultivarsWithDetailsMock.mockResolvedValue(threeCultivars().map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Marandu')).toBeInTheDocument())

        await pickGenus(testUser, 'Brachiaria')

        const searchBox = screen.getByPlaceholderText('Buscar cultivar...')
        await testUser.type(searchBox, 'Maran')

        expect(within(table).getByText('Marandu')).toBeInTheDocument()
        expect(within(table).queryByText('Basilisk')).not.toBeInTheDocument()
    })

    it('resets to page 1 when the genus filter changes', async () => {
        acceptLegalTerms()
        const many = Array.from({ length: 11 }, (_, i) =>
            cultivar({ id: `c-${i}`, name: `Cultivar ${i}`, species: 'Urochloa brizantha', species_genus: 'Brachiaria', species_label: 'Brachiaria brizantha' }),
        )
        getCultivarsWithDetailsMock.mockResolvedValue(many.map((c) => ({ ...c, details: null })))
        getCultivarSpeciesMock.mockResolvedValue(SPECIES_FIXTURE)

        const { testUser } = await loginAndGoToCultivars()
        const table = await waitFor(() => getTable())
        await waitFor(() => expect(within(table).getByText('Cultivar 0')).toBeInTheDocument())

        await testUser.click(screen.getByRole('button', { name: 'Próxima' }))
        await waitFor(() => expect(screen.getByText('2 / 2')).toBeInTheDocument())

        await pickGenus(testUser, 'Panicum')

        await waitFor(() => expect(screen.getByText('1 / 1')).toBeInTheDocument())
    })
})
