import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
vi.mock('@/features/auth/api/auth', () => ({ fetchWithRefresh: fetchMock }))

import { recordLegalAcceptance } from './legal'

// Recalculado aqui em vez de importado do build, para uma mudança no que o build hasheia aparecer.
function shippedDocumentsHash(): string {
    const dir = path.resolve(__dirname, '../assets')
    const hash = createHash('sha256')
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
        hash.update(name).update('\0').update(readFileSync(path.join(dir, name))).update('\0')
    }
    return hash.digest('hex')
}

beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(undefined)
})

describe('recordLegalAcceptance', () => {
    it('sends the hash of the documents this build ships', async () => {
        await recordLegalAcceptance('2026-10-19')
        const body = fetchMock.mock.calls[0][2]
        expect(body).toEqual({ document_version: '2026-10-19', document_hash: shippedDocumentsHash() })
        expect(body.document_hash).toMatch(/^[0-9a-f]{64}$/)
    })
})
