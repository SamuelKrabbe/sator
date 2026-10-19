import { renderHook, act } from '@testing-library/react'
import { beforeEach, expect, it } from 'vitest'
import { LEGAL_VERSION } from '@/features/legal/version'
import { useLegalAcceptance } from './useLegalAcceptance'

beforeEach(() => localStorage.clear())

it('treats a first visit as new, not an update', () => {
    const { result } = renderHook(() => useLegalAcceptance())
    expect(result.current).toMatchObject({ accepted: false, isUpdate: false })
})

it('flags an acceptance of an older version as an update until accepted again', () => {
    localStorage.setItem('legalAcceptance', JSON.stringify({ version: '2000-01-01', acceptedAt: '2000-01-01T00:00:00Z' }))
    const { result } = renderHook(() => useLegalAcceptance())
    expect(result.current).toMatchObject({ accepted: false, isUpdate: true })

    act(() => result.current.accept())
    expect(result.current.accepted).toBe(true)
    expect(JSON.parse(localStorage.getItem('legalAcceptance')!).version).toBe(LEGAL_VERSION)
})
