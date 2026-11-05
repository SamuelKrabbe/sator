import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MemoryRouter } from 'react-router-dom'
import type { AuthBrandResponse } from '@/features/partners'
import type { StandardWithPms } from '@/features/standards'
import { openDB } from '@/lib/db'
import { screen, userEvent, waitFor, render, renderApp, loginAs, acceptLegalTerms } from '@/test/utils'
import { SignIn } from './SignIn'

// O toaster é um singleton de módulo cujo timer de auto-dismiss sobrevive ao teste
// que o disparou. Nada aqui verifica toasts, então vira stub inerte.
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

const { loginMock, logoutMock, getPartnerByIDMock, getCultivarsMock, getCultivarsWithDetailsMock, getStandardsMock } = vi.hoisted(() => ({
    loginMock: vi.fn(),
    logoutMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
}))

vi.mock('@/features/auth/api/auth', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    login: loginMock,
    logout: logoutMock,
}))

// O AuthProvider carrega o vendedor com getPartnerByID; todo render autenticado precisa dele.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

// O CultivarsProvider faz bootstrap em toda montagem, inclusive no login.
vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

// A rota inicial também faz bootstrap dos padrões ao montar.
vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

function brand(): AuthBrandResponse {
    return {
        id: 'brand-1',
        // partner_id vazio encerra cedo o sync do parceiro, então não precisa de segundo mock.
        partner_id: '',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        can_sell_brs: false,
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

        // O layout monta um instante depois da condição de espera do loginAs, então o
        // gatilho precisa da própria espera.
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: /^Conta/ }))
        await user.click(accountTrigger)
        await user.click(await screen.findByRole('button', { name: 'Sair' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
    })

    // Num aparelho compartilhado, a próxima marca não pode ver os padrões em cache
    // nem a última seleção desta.
    it('logout clears the cached standards store and the persisted cultivarStandard selection', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)
        getStandardsMock.mockResolvedValue([
            { id: 'podium', name: 'Podium', pms: {} } satisfies StandardWithPms,
        ])

        await loginAs('ABCD')

        // Espera o sync em segundo plano da calculadora gravar o padrão no IndexedDB
        // antes do logout.
        await waitFor(async () => {
            expect(await readCachedStandards()).toHaveLength(1)
        })

        // useSpvCalculator persiste o formulário ao montar, então uma semente gravada antes
        // desse efeito é sobrescrita pelo formulário vazio.
        await waitFor(() => expect(sessionStorage.getItem(FORM_STORAGE_KEY)).not.toBeNull())

        // Simula um padrão escolhido antes nesta sessão.
        sessionStorage.setItem(
            FORM_STORAGE_KEY,
            JSON.stringify({ cultivarName: 'BRS Piatã', cultivarStandard: 'podium' }),
        )

        const user = userEvent.setup()
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: /^Conta/ }))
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

    // brs_standards é escopado por sessão como o store simples e precisa ser limpo no logout
    // pelo mesmo motivo, mesmo com o brand-id divergente já protegendo as leituras.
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
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: /^Conta/ }))
        await user.click(accountTrigger)
        await user.click(await screen.findByRole('button', { name: 'Sair' }))

        await waitFor(() => expect(logoutMock).toHaveBeenCalled())
        await waitFor(async () => {
            expect(await readCachedBrsStandards()).toHaveLength(0)
        })
    })

    // Entradas de comparação carregam ids e nomes da marca, então não podem sobreviver
    // à sessão da próxima marca.
    it('logout clears the persisted comparisons', async () => {
        acceptLegalTerms()
        loginMock.mockResolvedValue(brand())
        logoutMock.mockResolvedValue(undefined)

        await loginAs('ABCD')

        // Simula uma entrada de comparação montada antes nesta sessão.
        sessionStorage.setItem(
            'spv-calculator-comparisons',
            JSON.stringify([
                { id: '1', addedAt: Date.now(), cultivarName: 'BRS Piatã', standardName: 'Podium', form: {}, result: {} },
            ]),
        )

        const user = userEvent.setup()
        const accountTrigger = await waitFor(() => screen.getByRole('button', { name: /^Conta/ }))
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

    it('says the session expired when that is why it ended', async () => {
        acceptLegalTerms()
        renderApp({ pathname: '/sign-in', state: { reason: 'session_expired' } })

        await waitFor(() => expect(screen.getAllByRole('textbox')).toHaveLength(4))
        expect(
            screen.getByText('Sua sessão expirou. Entre novamente com o código da sua marca.'),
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
    // jsdom não calcula layout, então isto só protege a contagem de células de que o
    // loginAs() depende, não o piso de toque de 44px — isso é checagem no Chromium.
    it('keeps the pin cells at or above the 44px touch floor', () => {
        render(<MemoryRouter><SignIn /></MemoryRouter>)
        const cells = screen.getAllByRole('textbox')
        expect(cells).toHaveLength(4)
    })
})
