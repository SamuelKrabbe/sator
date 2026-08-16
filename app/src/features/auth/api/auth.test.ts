import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { login, logout } from './auth'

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
        // 1st call: POST /auth/brand/logout with an expired access token cookie -> 401
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        // 2nd call: POST /auth/brand/refresh -> succeeds, new access token cookie set
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))
        // 3rd call: retried POST /auth/brand/logout -> succeeds
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

        await expect(logout()).resolves.toBeUndefined()

        expect(fetchMock).toHaveBeenCalledTimes(3)
        const [first, second, third] = fetchMock.mock.calls
        expect(String(first[0])).toContain('/auth/brand/logout')
        expect(String(second[0])).toContain('/auth/brand/refresh')
        expect(String(third[0])).toContain('/auth/brand/logout')
    })

    it('resolves without throwing when the session is already fully expired', async () => {
        // Both the access token and the refresh token are expired/invalid.
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))
        fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'expired' }), { status: 401 }))

        // A logout call whose session is already gone must still resolve —
        // the caller (AuthProvider.handleLogout) has no catch, so a throw
        // here silently aborts clearing local state and navigating away,
        // which is exactly what "logout doesn't work" looks like to a user.
        await expect(logout()).resolves.toBeUndefined()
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
        // Cross-checks the IP-derived location the backend records; it is the
        // one field the client has to supply, since the server cannot infer it.
        expect(body.client_timezone).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
    })
})
