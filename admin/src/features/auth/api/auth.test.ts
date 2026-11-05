import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { logout } from './auth'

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
        // 1ª chamada: POST /auth/logout com cookie de acesso expirado -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2ª chamada: POST /auth/refresh -> sucesso, novo cookie de acesso
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
        // 3ª chamada: POST /auth/logout repetido -> sucesso
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

        await expect(logout()).resolves.toBeUndefined()

        expect(fetchMock).toHaveBeenCalledTimes(3)
        const [first, second, third] = fetchMock.mock.calls
        expect(String(first[0])).toContain('/auth/logout')
        expect(String(second[0])).toContain('/auth/refresh')
        expect(String(third[0])).toContain('/auth/logout')
    })

    it('resolves without throwing when the session is already fully expired', async () => {
        // O token de acesso e o de refresh estão expirados ou inválidos.
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        await expect(logout()).resolves.toBeUndefined()
    })
})
