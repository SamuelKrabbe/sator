import { describe, expect, it } from 'vitest'
import { ApiError, parseResponse } from './helpers'

describe('parseResponse', () => {
    it('carries the error code a client branches on', async () => {
        const res = new Response(JSON.stringify({ status: 409, error: 'prose', code: 'brand_resold' }), { status: 409 })
        const err = (await parseResponse(res, 'fallback').catch((e) => e)) as ApiError
        expect(err).toBeInstanceOf(ApiError)
        expect(err.code).toBe('brand_resold')
        expect(err.status).toBe(409)
    })
})
