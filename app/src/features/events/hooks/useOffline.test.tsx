import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { EventsContext } from '../context/EventsContext'
import { useOffline } from './useOffline'

let streamError: Error | null = null
let onLine = true

function wrapper({ children }: { children: ReactNode }) {
    return (
        <EventsContext.Provider value={{ lastEvent: null, error: streamError, revokedAt: 0, refreshAt: 0, bindSession: () => {} }}>
            {children}
        </EventsContext.Provider>
    )
}

function setOnLine(next: boolean) {
    onLine = next
    act(() => {
        window.dispatchEvent(new Event(next ? 'online' : 'offline'))
    })
}

beforeEach(() => {
    streamError = null
    onLine = true
    vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => onLine)
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

describe('useOffline', () => {
    it('stays false online', () => {
        const { result } = renderHook(() => useOffline(), { wrapper })
        expect(result.current).toBe(false)
    })

    it('turns true only once the offline state has held for 5s', () => {
        const { result } = renderHook(() => useOffline(), { wrapper })
        setOnLine(false)
        act(() => { vi.advanceTimersByTime(4999) })
        expect(result.current).toBe(false)
        act(() => { vi.advanceTimersByTime(1) })
        expect(result.current).toBe(true)
    })

    it('turns false at once on recovery', () => {
        const { result } = renderHook(() => useOffline(), { wrapper })
        setOnLine(false)
        act(() => { vi.advanceTimersByTime(5000) })
        expect(result.current).toBe(true)
        setOnLine(true)
        expect(result.current).toBe(false)
    })

    it('a flap shorter than the delay never shows, and the next outage waits again', () => {
        const { result } = renderHook(() => useOffline(), { wrapper })
        setOnLine(false)
        act(() => { vi.advanceTimersByTime(3000) })
        setOnLine(true)
        setOnLine(false)
        act(() => { vi.advanceTimersByTime(3000) })
        expect(result.current).toBe(false)
    })

    it('a failed event stream alone counts after 5s', () => {
        streamError = new Error('lost')
        const { result } = renderHook(() => useOffline(), { wrapper })
        act(() => { vi.advanceTimersByTime(4999) })
        expect(result.current).toBe(false)
        act(() => { vi.advanceTimersByTime(1) })
        expect(result.current).toBe(true)
    })

    it('honours a custom delay', () => {
        const { result } = renderHook(() => useOffline(1000), { wrapper })
        setOnLine(false)
        act(() => { vi.advanceTimersByTime(1000) })
        expect(result.current).toBe(true)
    })
})
