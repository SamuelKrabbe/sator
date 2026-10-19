import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_BASE } from '@/lib/api'
import { sendUsagePing } from './usage'

const realFetch = globalThis.fetch

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('sendUsagePing', () => {
    it('posts only the device id to the ping route', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
        globalThis.fetch = fetchMock as unknown as typeof fetch

        await expect(sendUsagePing('device-1')).resolves.toBeUndefined()

        const [url, init] = fetchMock.mock.calls[0]
        expect(url).toBe(`${API_BASE}/usage/ping`)
        expect(init).toMatchObject({ method: 'POST', credentials: 'include' })
        expect(JSON.parse(init.body)).toEqual({ device_id: 'device-1' })
    })

    it('rejects with the API error when the code is gone', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ error: 'gone', code: 'not_found' }), { status: 404 }),
        ) as unknown as typeof fetch

        await expect(sendUsagePing('device-1')).rejects.toMatchObject({ status: 404 })
    })
})
