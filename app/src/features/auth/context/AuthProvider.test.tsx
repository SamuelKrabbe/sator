import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AuthBrandResponse } from '@/features/partners'
import { ApiError } from '@/lib/api'
import { renderApp, waitFor, acceptLegalTerms, screen, userEvent } from '@/test/utils'

declare const __APP_NAME__: string

vi.mock('@/components/ui/toaster', () => ({
    Toaster: () => null,
}))
vi.mock('@/components/ui/toaster-instance', () => ({
    toaster: { create: vi.fn(), remove: vi.fn(), dismiss: vi.fn() },
}))

const APP_NAMESPACE = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}`
const STORAGE_KEY = `${APP_NAMESPACE}:partner_brand`

const {
    navigateMock,
    getPartnerByIDMock,
    getCultivarsMock,
    getCultivarsWithDetailsMock,
    getStandardsMock,
    getMeMock,
    loginMock,
} = vi.hoisted(() => ({
    getMeMock: vi.fn(),
    loginMock: vi.fn(),
    navigateMock: vi.fn(),
    getPartnerByIDMock: vi.fn(),
    getCultivarsMock: vi.fn(),
    getCultivarsWithDetailsMock: vi.fn(),
    getStandardsMock: vi.fn(),
}))

vi.mock('react-router-dom', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    useNavigate: () => navigateMock,
}))

// Mesma exigência do SignIn.test.tsx: o Footer lê o vendedor de useAuth(), que o
// AuthProvider preenche com getPartnerByID.
vi.mock('@/features/partners/api', () => ({
    getPartnerByID: getPartnerByIDMock,
}))

vi.mock('@/features/cultivars/api', () => ({
    getCultivars: getCultivarsMock,
    getCultivarsWithDetails: getCultivarsWithDetailsMock,
}))

vi.mock('@/features/standards/api', () => ({
    getStandards: getStandardsMock,
}))

// Só getMe e login são trocados: logout e o wrapper de refresh são usados por todo
// o app que renderApp monta.
vi.mock('@/features/auth/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/auth/api')>()),
    getMe: getMeMock,
    login: loginMock,
}))

// Espiona a limpeza de cache real em vez de substituí-la, para os outros testes
// manterem o comportamento.
vi.mock('@/features/standards', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/features/standards')>()
    return {
        ...actual,
        deleteAllStandards: vi.fn(actual.deleteAllStandards),
        deleteAllBrsStandards: vi.fn(actual.deleteAllBrsStandards),
    }
})

vi.mock('@/lib/apiCache', () => ({ clearApiCache: vi.fn() }))

import { deleteAllStandards } from '@/features/standards'
import { clearApiCache } from '@/lib/apiCache'
import { getLastEventID, saveLastEvent } from '@/features/events/storage'
import { readDataAge } from '@/lib/syncStamps'
import { listHistory, putHistory } from '@/features/history/storage/historyStorage'
import { listClients, rememberClient } from '@/features/history/storage/clientStorage'
import { getCachedLogo, getLogoEpoch, saveLogo } from '@/features/images/storage/logoCache'

function brandWithPartner(overrides: Partial<AuthBrandResponse> = {}): AuthBrandResponse {
    return {
        id: 'brand-1',
        partner_id: 'partner-1',
        logo_image_id: '',
        name: 'Test Brand',
        code: 'ABCD',
        can_sell_brs: false,
        created_at: '',
        ...overrides,
    }
}

function seedBrand() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(brandWithPartner()))
}

beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    sessionStorage.clear()
    getCultivarsMock.mockResolvedValue([])
    getCultivarsWithDetailsMock.mockResolvedValue([])
    getStandardsMock.mockResolvedValue([])
    getMeMock.mockResolvedValue(brandWithPartner())
})

describe('AuthProvider partner re-sync', () => {
    it('signs out when the partner-sync call reports the partner is inactive', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'partner_inactive' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
        expect(deleteAllStandards).toHaveBeenCalled()
    })

    // Os logos são arte da própria marca, em cache para relatórios offline; o próximo
    // login neste aparelho não pode herdá-los.
    it('empties the cached logo bytes on sign-out', async () => {
        acceptLegalTerms()
        seedBrand()
        await saveLogo('logo-1', new Blob(['png'], { type: 'image/png' }), 'brand-1', getLogoEpoch())
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(async () => {
            expect(await getCachedLogo('logo-1', 'brand-1')).toBeNull()
        })
    })

    // O cache de API do worker é indexado só pela URL, então a próxima marca receberia offline
    // as respostas desta; um fim forçado (não só o botão Sair) também precisa limpá-lo.
    it('sweeps the worker API cache and the stored event cursor when the session ends', async () => {
        acceptLegalTerms()
        seedBrand()
        await saveLastEvent({ id: 77 })
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => expect(clearApiCache).toHaveBeenCalled())
        await waitFor(async () => expect(await getLastEventID()).toBeNull())
    })

    // Dados do site bloqueados rejeitam todo clear; um `void` puro deixa cada um sem tratamento.
    it('warns instead of leaving an unhandled rejection when a cache clear fails on sign-out', async () => {
        acceptLegalTerms()
        seedBrand()
        vi.mocked(deleteAllStandards).mockRejectedValueOnce(new Error('IndexedDB blocked'))
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/sign-in', expect.anything()))
        await waitFor(() => expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('deleteAllStandards'),
            expect.any(Error),
        ))
        warn.mockRestore()
    })

    // useSpvCalculator restaura o card de resultado desta chave, então uma sobra mostraria
    // os números da marca anterior ao próximo login na mesma aba.
    it('drops the stored calculator result and comparisons on sign-out', async () => {
        acceptLegalTerms()
        seedBrand()
        sessionStorage.setItem('spv-calculator-result', JSON.stringify({ pms: '25' }))
        sessionStorage.setItem('spv-calculator-comparisons', JSON.stringify([{ id: 'x' }]))
        sessionStorage.setItem('spv-calculator-area', JSON.stringify('12'))
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/sign-in', expect.anything()))
        expect(sessionStorage.getItem('spv-calculator-result')).toBeNull()
        expect(sessionStorage.getItem('spv-calculator-comparisons')).toBeNull()
        expect(sessionStorage.getItem('spv-calculator-area')).toBeNull()
    })

    // Um carimbo que sobrevive ao logout dataria os dados offline da próxima marca com os desta.
    it('clears the sync stamps on sign-out', async () => {
        acceptLegalTerms()
        seedBrand()
        const removeItem = vi.spyOn(Storage.prototype, 'removeItem')
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/sign-in', expect.anything()))
        expect(removeItem).toHaveBeenCalledWith('sator-sync-stamps')
        removeItem.mockRestore()
    })

    // O histórico guarda nomes de clientes; o próximo código a entrar neste aparelho não pode vê-los.
    it('empties the local history, client suggestions and history session on sign-out', async () => {
        acceptLegalTerms()
        seedBrand()
        await putHistory({
            id: 'h1', sessionBrandId: 'brand-1', at: Date.now(), cultivarName: 'Marandu', standardName: '',
            form: {} as never, result: {} as never,
        })
        await rememberClient('brand-1', 'João', 'Fazenda', Date.now())
        sessionStorage.setItem('spv-calculator-history-session', 'h1')
        getPartnerByIDMock.mockRejectedValue(
            new ApiError('partner is not active', 403, 'partner_inactive'),
        )

        renderApp('/')

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/sign-in', expect.anything()))
        await waitFor(async () => {
            expect(await listHistory('brand-1')).toEqual([])
            expect(await listClients('brand-1')).toEqual([])
        })
        expect(sessionStorage.getItem('spv-calculator-history-session')).toBeNull()
    })

    it('stamps both syncs for the signed-in brand once they reach the cache', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Basso', logo_image_id: null })

        renderApp('/')

        await waitFor(() => expect(readDataAge('brand-1')).not.toBeNull())
        expect(readDataAge('another-brand')).toBeNull()
    })

    it('does not sign out when the partner sync fails for any other reason', async () => {
        acceptLegalTerms()
        seedBrand()
        const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        getPartnerByIDMock.mockRejectedValue(new TypeError('Failed to fetch'))

        renderApp('/')

        await waitFor(() => expect(consoleErrorSpy).toHaveBeenCalled())
        expect(navigateMock).not.toHaveBeenCalled()
        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()

        consoleErrorSpy.mockRestore()
    })
})

// O AuthProvider monta acima de todo error boundary, então um throw aqui é tela branca.
describe('AuthProvider with blocked localStorage', () => {
    const spies: Array<{ mockRestore: () => void }> = []

    function blockBrandKey(method: 'getItem' | 'setItem') {
        const original = Storage.prototype[method] as (...args: string[]) => unknown
        const spy = vi.spyOn(Storage.prototype, method).mockImplementation(function (this: Storage, ...args: string[]) {
            if (args[0] === STORAGE_KEY) throw new DOMException('blocked', 'SecurityError')
            return original.apply(this, args)
        } as never)
        spies.push(spy)
    }

    afterEach(() => {
        spies.splice(0).forEach((spy) => spy.mockRestore())
    })

    it('boots signed out instead of crashing when the cached brand cannot be read', () => {
        acceptLegalTerms()
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        spies.push(warn)
        blockBrandKey('getItem')

        expect(() => renderApp('/')).not.toThrow()
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('cached brand'), expect.anything())
    })

    it('still signs in when the brand cannot be cached', async () => {
        acceptLegalTerms()
        spies.push(vi.spyOn(console, 'warn').mockImplementation(() => {}))
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        loginMock.mockResolvedValue(brandWithPartner())
        blockBrandKey('setItem')

        const user = userEvent.setup()
        renderApp('/sign-in')
        const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
        for (let i = 0; i < 4; i++) {
            await user.click(cells[i])
            await user.keyboard('1234'[i])
        }

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/'))
    })
})

// O refresh token já está morto no servidor quando isto chega; sem isto o usuário
// segue trabalhando pelo resto da vida do access token.
describe('AuthProvider session revocation', () => {
    it('signs out when the server revokes this brand\'s sessions', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/', { revokedAt: Date.now() })

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    it('says the access was deactivated when that is why the server revoked it', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/', { revokedAt: Date.now(), revokeReason: 'partner_inactive' })

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'partner_inactive' },
            })
        })
    })

    // revokedAt só avança, então um segundo login na mesma página vê o mesmo carimbo
    // velho; deslogar de novo trancaria a marca fora até um reload.
    it('lets the brand sign in again while the revoke timestamp still stands', async () => {
        acceptLegalTerms()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        loginMock.mockResolvedValue(brandWithPartner())

        const user = userEvent.setup()
        renderApp('/sign-in', { revokedAt: Date.now() })

        // O auto-advance do zag perde caracteres no jsdom, então cada célula é digitada sozinha.
        const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
        for (let i = 0; i < 4; i++) {
            await user.click(cells[i])
            await user.keyboard('1234'[i])
        }

        await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/'))
        expect(navigateMock).not.toHaveBeenCalledWith('/sign-in', {
            state: { reason: 'sessions_revoked' },
        })
        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    })

    // Um aparelho de que ninguém saiu (dados limpos, cookie expirado offline) ainda pode guardar
    // respostas em cache da última marca; entrar com outra marca é a hora de descartá-las.
    it('sweeps the worker API cache when a different brand signs in', async () => {
        acceptLegalTerms()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        loginMock.mockResolvedValue(brandWithPartner())

        const user = userEvent.setup()
        renderApp('/sign-in')
        const cells = screen.getAllByRole('textbox') as HTMLInputElement[]
        for (let i = 0; i < 4; i++) {
            await user.click(cells[i])
            await user.keyboard('1234'[i])
        }

        await waitFor(() => expect(clearApiCache).toHaveBeenCalled())
    })

    it('leaves the worker API cache alone while the same brand refreshes', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockResolvedValue(brandWithPartner({ name: 'Renamed' }))

        renderApp('/')

        await waitFor(() => expect(getMeMock).toHaveBeenCalled())
        await waitFor(() => expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).name).toBe('Renamed'))
        expect(clearApiCache).not.toHaveBeenCalled()
    })

    // O frame SSE só chega a um stream vivo. Um celular em segundo plano ou offline
    // durante a revogação não ouve nada, então o 403 é o que de fato derruba.
    it('signs out when a call reports the sessions were revoked', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockRejectedValue(
            new ApiError("this brand's sessions were ended by staff", 403, 'sessions_revoked'),
        )

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    it('signs out when the partner sync reports the sessions were revoked', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockRejectedValue(
            new ApiError("this brand's sessions were ended by staff", 403, 'sessions_revoked'),
        )

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    // Um cliente offline-first pode passar horas sem fazer requisição, então voltar
    // ao primeiro plano precisa perguntar ao servidor se a sessão ainda existe.
    it('re-checks the session when the app returns to the foreground', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/')
        await waitFor(() => expect(getMeMock).toHaveBeenCalledTimes(1))

        getMeMock.mockRejectedValue(
            new ApiError("this brand's sessions were ended by staff", 403, 'sessions_revoked'),
        )
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
        document.dispatchEvent(new Event('visibilitychange'))

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'sessions_revoked' },
            })
        })
    })

    it('does nothing when no revocation has arrived', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })

        renderApp('/')

        await waitFor(() => expect(getPartnerByIDMock).toHaveBeenCalled())
        expect(navigateMock).not.toHaveBeenCalledWith('/sign-in', {
            state: { reason: 'sessions_revoked' },
        })
    })
})

// Um refresh token morto deixava a marca em cache na tela enquanto toda chamada
// por trás falhava, sem saída além de deslogar à mão.
describe('AuthProvider session expiry', () => {
    it('signs out with a reason when the server no longer knows the session', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockResolvedValue(null)

        renderApp('/')

        await waitFor(() => {
            expect(navigateMock).toHaveBeenCalledWith('/sign-in', {
                state: { reason: 'session_expired' },
            })
        })
        expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    it('binds the event stream to the signed-in brand and releases it on sign-out', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockResolvedValue(null)
        const bindSession = vi.fn()

        renderApp('/', { bindSession })

        await waitFor(() => expect(bindSession).toHaveBeenCalledWith('brand-1'))
        await waitFor(() => expect(bindSession).toHaveBeenLastCalledWith(null))
    })
})

describe('AuthProvider session refresh', () => {
    it('refreshes the cached brand on boot, so a licence flip cannot ossify at login', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        getMeMock.mockResolvedValue(brandWithPartner({ can_sell_brs: true }))

        renderApp('/')

        await waitFor(() => expect(getMeMock).toHaveBeenCalled())
        await waitFor(() =>
            expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).can_sell_brs).toBe(true),
        )
    })

    it('keeps the cached brand usable when the refresh fails offline', async () => {
        acceptLegalTerms()
        seedBrand()
        getPartnerByIDMock.mockResolvedValue({ id: 'partner-1', name: 'Partner', is_active: true })
        const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
        getMeMock.mockRejectedValue(new TypeError('Failed to fetch'))

        renderApp('/')

        await waitFor(() => expect(consoleWarnSpy).toHaveBeenCalled())
        expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
        expect(navigateMock).not.toHaveBeenCalledWith('/sign-in', expect.anything())
        consoleWarnSpy.mockRestore()
    })
})
