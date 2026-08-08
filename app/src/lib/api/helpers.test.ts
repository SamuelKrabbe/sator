import { describe, expect, it } from 'vitest'
import { ApiError, parseResponse } from './helpers'

describe('parseResponse', () => {
  it('throws an ApiError carrying status and code', async () => {
    const res = new Response(
      JSON.stringify({ status: 403, error: 'partner is not active', code: 'partner_inactive' }),
      { status: 403 },
    )
    await expect(parseResponse(res, 'fallback')).rejects.toSatisfy((err: unknown) => {
      expect(err).toBeInstanceOf(ApiError)
      expect(err).toBeInstanceOf(Error)
      expect((err as ApiError).status).toBe(403)
      expect((err as ApiError).code).toBe('partner_inactive')
      expect((err as ApiError).message).toBe('partner is not active')
      return true
    })
  })

  it('still throws for a body with no code', async () => {
    const res = new Response(JSON.stringify({ error: 'boom' }), { status: 500 })
    await expect(parseResponse(res, 'fallback')).rejects.toThrow('boom')
  })
})
