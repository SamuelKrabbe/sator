import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, API_BASE } from '@/lib/api'
import type { NegotiationPayload } from '../types'
import { sendNegotiation } from './negotiations'

const realFetch = globalThis.fetch

const payload: NegotiationPayload = {
    id: '11111111-1111-4111-8111-111111111111',
    kind: 'calculation',
    format: 'pdf',
    delivery: 'shared',
    currency: 'BRL',
    client_name: 'Ana',
    farm_name: '',
    delivered_at: '2026-10-19T14:30:00.000Z',
    items: [],
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('sendNegotiation', () => {
    it('posts the payload as is to the negotiations route', async () => {
        const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: payload.id }), { status: 201 }))
        globalThis.fetch = fetchMock as unknown as typeof fetch

        await sendNegotiation(payload)

        const [url, init] = fetchMock.mock.calls[0]
        expect(url).toBe(`${API_BASE}/negotiations`)
        expect(init).toMatchObject({ method: 'POST', credentials: 'include' })
        expect(JSON.parse(init.body)).toEqual(payload)
    })

    it('treats the 200 answer for an id the server already holds as done', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: payload.id }), { status: 200 })) as unknown as typeof fetch

        await expect(sendNegotiation(payload)).resolves.toBeUndefined()
    })

    it('rejects with the API error on a 400', async () => {
        globalThis.fetch = vi.fn().mockResolvedValue(
            new Response(JSON.stringify({ error: 'bad', code: 'invalid_negotiation' }), { status: 400 }),
        ) as unknown as typeof fetch

        await expect(sendNegotiation(payload)).rejects.toMatchObject({ status: 400, code: 'invalid_negotiation' })
        await expect(sendNegotiation(payload)).rejects.toBeInstanceOf(ApiError)
    })
})
