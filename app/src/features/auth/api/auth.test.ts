import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchWithRefresh, getMe, login, logout } from './auth'
import { ApiError } from '@/lib/api'

describe('logout', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('refreshes an expired access token and retries logout instead of throwing', async () => {
        // 1ª chamada: POST /auth/brand/logout com cookie de access token expirado -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2ª chamada: POST /auth/brand/refresh -> sucesso, novo cookie de access token
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
        // 3ª chamada: POST /auth/brand/logout repetido -> sucesso
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

        await expect(logout()).resolves.toBeUndefined()

        expect(fetchMock).toHaveBeenCalledTimes(3)
        const [first, second, third] = fetchMock.mock.calls
        expect(String(first[0])).toContain('/auth/brand/logout')
        expect(String(second[0])).toContain('/auth/brand/refresh')
        expect(String(third[0])).toContain('/auth/brand/logout')
    })

    it('resolves without throwing when the session is already fully expired', async () => {
        // Access token e refresh token expirados/inválidos.
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        // handleLogout não tem catch: um throw aqui interrompe a limpeza do estado local,
        // e é exatamente essa a cara de "o logout não funciona".
        await expect(logout()).resolves.toBeUndefined()
    })
})

describe('getMe', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    const unauthorized = () => new Response(JSON.stringify({ error: 'expired' }), { status: 401 })
    const brand = { id: 'brand-1', name: 'Brand' }

    it('reports the session over only when the refresh token is refused', async () => {
        fetchMock.mockResolvedValueOnce(unauthorized())
        fetchMock.mockResolvedValueOnce(unauthorized())
        fetchMock.mockResolvedValueOnce(unauthorized())

        await expect(getMe()).resolves.toBeNull()
    })

    // Outra aba pode girar o refresh token antes: o refresh desta falha, mas o
    // cookie jar já guarda o novo access token.
    it('retries once with whatever session another tab left behind', async () => {
        fetchMock.mockResolvedValueOnce(unauthorized())
        fetchMock.mockResolvedValueOnce(unauthorized())
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ data: brand }), { status: 200 }))

        await expect(getMe()).resolves.toEqual(brand)
    })

    it('carries a deactivation found at refresh through to the caller', async () => {
        fetchMock.mockResolvedValueOnce(unauthorized())
        fetchMock.mockResolvedValueOnce(
            new Response(JSON.stringify({ error: 'partner is not active', code: 'partner_inactive' }), { status: 403 }),
        )

        await expect(getMe()).rejects.toMatchObject({ code: 'partner_inactive' })
    })

    // Deslogar um vendedor por uma oscilação do servidor não perde nada no servidor
    // e perde tudo diante do cliente.
    it('treats a failed refresh as transient, not as the end of the session', async () => {
        fetchMock.mockResolvedValueOnce(unauthorized())
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'internal server error' }), { status: 500 }))

        await expect(getMe()).rejects.toBeInstanceOf(ApiError)
    })
})

describe('login', () => {
    let fetchMock: ReturnType<typeof vi.fn>

    beforeEach(() => {
        fetchMock = vi.fn()
        vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('sends the browser timezone in the login request body', async () => {
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }))

        await login({ code: '1234' })

        const [, options] = fetchMock.mock.calls[0]
        const body = JSON.parse(String((options as RequestInit).body))
        expect(body.code).toBe('1234')
        // Confere a localização derivada do IP que o backend grava; é o único campo
        // que o cliente precisa enviar, pois o servidor não consegue inferi-lo.
        expect(body.client_timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
    })
})

describe('fetchWithRefresh', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('hands the response it parsed to onResponse', async () => {
        const res = new Response(JSON.stringify({ data: [1] }), { headers: { Date: 'Tue, 20 Oct 2026 00:00:00 GMT' } })
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res))
        const seen: string[] = []

        const data = await fetchWithRefresh<number[]>('/api/v1/x', 'GET', undefined, (r) => seen.push(r.headers.get('Date') ?? ''))

        expect(data).toEqual([1])
        expect(seen).toEqual(['Tue, 20 Oct 2026 00:00:00 GMT'])
    })
})
