import { describe, expect, it, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { LEGAL_VERSION } from '@/features/legal/version'
import { useLegalAcceptanceSync } from './useLegalAcceptanceSync'

const { recordMock } = vi.hoisted(() => ({ recordMock: vi.fn() }))
vi.mock('../api/legal', () => ({ recordLegalAcceptance: recordMock }))

const SYNCED_KEY = 'legalAcceptanceSynced'

beforeEach(() => {
    localStorage.clear()
    recordMock.mockReset().mockResolvedValue(undefined)
})

describe('useLegalAcceptanceSync', () => {
    it('does not post without a session', () => {
        renderHook(() => useLegalAcceptanceSync(false))
        expect(recordMock).not.toHaveBeenCalled()
    })

    it('posts the current version once a session exists and remembers it', async () => {
        renderHook(() => useLegalAcceptanceSync(true))
        await waitFor(() => expect(recordMock).toHaveBeenCalledWith(LEGAL_VERSION))
        await waitFor(() => expect(localStorage.getItem(SYNCED_KEY)).toBe(LEGAL_VERSION))
    })

    it('skips the post when this version was already synced', () => {
        localStorage.setItem(SYNCED_KEY, LEGAL_VERSION)
        renderHook(() => useLegalAcceptanceSync(true))
        expect(recordMock).not.toHaveBeenCalled()
    })

    it('posts again when the stored version is stale', async () => {
        localStorage.setItem(SYNCED_KEY, '2000-01-01')
        renderHook(() => useLegalAcceptanceSync(true))
        await waitFor(() => expect(recordMock).toHaveBeenCalledWith(LEGAL_VERSION))
    })

    it('leaves the marker unset when the post fails, so the next mount retries', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => { })
        recordMock.mockRejectedValue(new Error('offline'))
        renderHook(() => useLegalAcceptanceSync(true))
        await waitFor(() => expect(recordMock).toHaveBeenCalled())
        expect(localStorage.getItem(SYNCED_KEY)).toBeNull()
    })
})
