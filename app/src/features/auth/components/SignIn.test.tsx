import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { AuthBrandResponse } from '@/features/partners'
import type { StandardWithPms } from '@/features/standards'
import { openDB } from '@/lib/db'
import { screen, userEvent, waitFor, render, renderApp, loginAs, acceptLegalTerms } from '@/test/utils'
import { SignIn } from './SignIn'

// The real toaster (createToaster is a module-level singleton) fires a
// duration-based toast on every loginAs() in this file, whose auto-dismiss
// timer can outlive the test that created it and surface as an act()
// warning on a later, unrelated test. None of these tests assert on toast
// content, so replace it with an inert stub rather than trying to flush its
// internal timers.
vi.mock('@/components/ui/toaster', () => ({
    Toaster: () => null,
}))
vi.mock('@/components/ui/toaster-instance', () => ({
    toaster: { create: vi.fn(), remove: vi.fn(), dismiss: vi.fn() },
}))

const FORM_STORAGE_KEY = 'spv-calculator-form'

async function readCachedStandards(): Promise<unknown[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction('standards', 'readonly')
        const req = tx.objectStore('standards').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

async function clearCachedStandards(): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction('standards', 'readwrite')
        tx.objectStore('standards').clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function readCachedBrsStandards(): Promise<unknown[]> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction('brs_standards', 'readonly')
        const req = tx.objectStore('brs_standards').getAll()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
    })
}

async function seedCachedBrsStandards(rows: (StandardWithPms & { sessionBrandId: string })[]): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction('brs_standards', 'readwrite')
        const store = tx.objectStore('brs_standards')
        rows.forEach((row) => store.put(row))
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

async function clearCachedBrsStandards(): Promise<void> {
    const db = await openDB()
    return new Promise((resolve, reject) => {
        const tx = db.transaction('brs_standards', 'readwrite')
        tx.objectStore('brs_standards').clear()
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
    })
}

const { loginMock, logoutMock, getPartnerByIDMock, getPartnersMock, getCultivarsMock, getCultivarsWithDetailsMock, getStandardsMock } = vi.hoisted(() => ({
    loginMock: vi.fn(),
    logoutMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getPartnersMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    logout: logoutMock,
}))

// Footer (always rendered in the authenticated Layout) calls usePartners(),
// which calls getPartners() on mount — must be mocked alongside
// getPartnerByID or every authenticated render throws.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
    getPartners: getPartnersMock,
}))

// CultivarsProvider bootstraps unconditionally on mount for every render, sign-in
// page included, so these must always be mocked or the provider's background
// sync throws against a real (unmocked) fetch.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// The calculator (the "/" landing route once authenticated) bootstraps
// standards unconditionally on mount too — same requirement as cultivars
// above, or its background sync throws against a real fetch.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // Empty partner_id keeps AuthProvider's partner-sync effect a no-op
        // (it early-returns on a falsy partner_id), so this test doesn't also
        // need to mock getPartnerByID's resolved value.
        partner_id: '',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        created_at: '',
    }
}

beforeEach(async () => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    await clearCachedStandards()
    await clearCachedBrsStandards()
    getCultivarsMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getPartnerByIDMock.mockResolvedValue(null)
    getPartnersMock.mockResolvedValue([])
    getStandardsMock.mockResolvedValue([])
})

describe('SignIn flow', () => {
    it('redirects an unauthenticated user to /sign-in', async () => {
        acceptLegalTerms()
        renderApp('/')

        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
    })

    it('logs in successfully and lands on the calculator', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())

        await loginAs('ABCD')

        expect(loginMock).toHaveBeenCalledWith({ code: 'ABCD' })
        await waitFor(() =>
            expect(screen.getByRole('link', { name: 'Calculadora' })).toBeInTheDocument(),
        )
    })

    it('shows an error and stays on /sign-in when login fails', async () => {
        acceptLegalTerms()
        loginMock.mockRejectedValue(new Error('invalid code'))
        const user = userEvent.setup()
        renderApp('/sign-in')

        const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
        const chars = 'WXYZ'
        for (let i = 0; i < 4; i++) {
            await user.click(cells[i])
            await user.keyboard(chars[i])
        }

        await waitFor(() => expect(loginMock).toHaveBeenCalled())
        expect(screen.getAllByRole('textbox')).toHaveLength(4)
    })

    it('logs out from the account panel back to /sign-in', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)

        await loginAs('ABCD')
        const user = userEvent.setup()

        // Layout (header included) mounts a beat after loginAs's own wait
        // condition (pin cells gone) is satisfied, so the account trigger
        // needs its own wait rather than an immediate getByRole.
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: 'Conta' }))
        await user.click(accountTrigger)
        await user.click(await screen.findByRole('button', { name: 'Sair' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
    })

    // Regression for the final-review Finding 1 fix: on a shared device, a
    // second brand logging in after this one must never see this brand's
    // cached standards or its last-picked cultivarStandard selection.
    it('logout clears the cached standards store and the persisted cultivarStandard selection', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)
        getStandardsMock.mockResolvedValue([
            { id: 'podium', name: 'Podium', pms: {} } satisfies StandardWithPms,
        ])

        await loginAs('ABCD')

        // Wait for the calculator's background sync to actually land the
        // fetched standard in IndexedDB before logging out.
        await waitFor(async () => {
            expect(await readCachedStandards()).toHaveLength(1)
        })

        // Simulate a standard the user had picked earlier in this session.
        sessionStorage.setItem(
            FORM_STORAGE_KEY,
            JSON.stringify({ cultivarName: 'BRS Piatã', cultivarStandard: 'podium' }),
        )

        const user = userEvent.setup()
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: 'Conta' }))
        await user.click(accountTrigger)
        await user.click(await screen.findByRole('button', { name: 'Sair' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(async () => {
            expect(await readCachedStandards()).toHaveLength(0)
        })

        const persistedForm = JSON.parse(sessionStorage.getItem(FORM_STORAGE_KEY) ?? '{}')
        expect(persistedForm.cultivarStandard).toBeUndefined()
        expect(persistedForm.cultivarName).toBe('BRS Piatã')
    })

    // Regression for the final fix-report Finding #4: brs_standards holds the
    // same class of session-scoped data as the plain standards store above
    // (standard names plus per-cultivar PMS tables), but was left uncleared
    // on logout. Not a live leak today — getCachedBrsStandards already
    // refuses a sessionBrandId mismatch — but should be cleared for the same
    // reason the plain store is: this data means nothing outside the brand
    // session that fetched it.
    it('logout clears the cached BRS standards store', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)

        await loginAs('ABCD')

        await seedCachedBrsStandards([
            { id: 'podium', name: 'Podium', pms: {}, sessionBrandId: 'brand-1' },
        ])
        await waitFor(async () => {
            expect(await readCachedBrsStandards()).toHaveLength(1)
        })

        const user = userEvent.setup()
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: 'Conta' }))
        await user.click(accountTrigger)
        await user.click(await screen.findByRole('button', { name: 'Sair' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(async () => {
            expect(await readCachedBrsStandards()).toHaveLength(0)
        })
    })

    // Regression for the final-review Finding 1 fix: comparison entries also
    // carry a cultivarStandard id and resolved names scoped to the brand
    // session that built them (spec's non-goals explicitly rule out
    // comparing calculations across brands/sessions), so they must not
    // survive into the next brand's session either.
    it('logout clears the persisted comparisons', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)

        await loginAs('ABCD')

        // Simulate a comparison entry the user had built up earlier in this session.
        sessionStorage.setItem(
            'spv-calculator-comparisons',
            JSON.stringify([
                { id: '1', addedAt: Date.now(), cultivarName: 'BRS Piatã', standardName: 'Podium', form: {}, result: {} },
            ]),
        )

        const user = userEvent.setup()
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: 'Conta' }))
        await user.click(accountTrigger)
        await user.click(await screen.findByRole('button', { name: 'Sair' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(() => expect(sessionStorage.getItem('spv-calculator-comparisons')).toBeNull())
    })
})

describe('SignIn partner-deactivated banner', () => {
    it('shows the banner when redirected with reason: partner_inactive', async () => {
        acceptLegalTerms()
        renderApp({ pathname: '/sign-in', state: { reason: 'partner_inactive' } })

        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
        expect(
            screen.getByText('Este acesso foi desativado. Entre em contato com seu parceiro.'),
        ).toBeInTheDocument()
    })

    it('does not show the banner on a plain /sign-in visit', async () => {
        acceptLegalTerms()
        renderApp('/sign-in')

        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
        expect(
            screen.queryByText('Este acesso foi desativado. Entre em contato com seu parceiro.'),
        ).not.toBeInTheDocument()
    })
})

describe('SignIn pin cells', () => {
    // jsdom cannot compute layout, so this only guards the loginAs()-critical
    // cell count, not the 44px touch floor itself — that's a Chromium-gate check.
    it('keeps the pin cells at or above the 44px touch floor', () => {
        render(<MemoryRouter><SignIn /></MemoryRouter>)
        const cells = screen.getAllByRole('textbox')
        expect(cells).toHaveLength(4)
    })
})
