import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { EventsContext } from '../context/EventsContext'
import type { SSEEvent } from '../types/events'
import { SYNC_COALESCE_MS, useEntitySync } from './useEntitySync'

function event(id: number, entity: string): SSEEvent {
    return { id, type: 'updated', entity, created_by: 'staff', created_at: '2026-09-09T00:00:00Z' }
}

// Alterado entre rerenders, exatamente como o provider real troca lastEvent.
let currentEvent: SSEEvent | null = null

function wrapper({ children }: { children: ReactNode }) {
    return (
        <EventsContext.Provider value={{ lastEvent: currentEvent, error: null, revokedAt: 0, refreshAt: 0, bindSession: () => {} }}>
            {children}
        </EventsContext.Provider>
    )
}

function mount(entities: string[], onSync: () => void) {
    const view = renderHook(() => useEntitySync(entities, onSync), { wrapper })
    return {
        ...view,
        emit(next: SSEEvent) {
            currentEvent = next
            act(() => view.rerender())
        },
    }
}

beforeEach(() => {
    currentEvent = null
    vi.useFakeTimers()
})

afterEach(() => {
    vi.useRealTimers()
})

describe('useEntitySync', () => {
    it('runs nothing before an event arrives', () => {
        const onSync = vi.fn()

        mount(['cultivars'], onSync)

        expect(onSync).not.toHaveBeenCalled()
    })

    // Borda inicial: uma edição isolada é o caso comum e não pode esperar a janela.
    it('runs immediately on the first matching event', () => {
        const onSync = vi.fn()
        const { emit } = mount(['cultivars'], onSync)

        emit(event(1, 'cultivars'))

        expect(onSync).toHaveBeenCalledTimes(1)
    })

    it('ignores an event for an entity it did not ask for', () => {
        const onSync = vi.fn()
        const { emit } = mount(['cultivars'], onSync)

        emit(event(1, 'partners'))

        expect(onSync).not.toHaveBeenCalled()
    })

    it('matches any of the entities it was given', () => {
        const onSync = vi.fn()
        const { emit } = mount(['sync', 'cultivars', 'cultivar_details'], onSync)

        emit(event(1, 'cultivar_details'))

        expect(onSync).toHaveBeenCalledTimes(1)
    })

    // Uma edição em massa custava um refetch e uma regravação de cache por linha, num celular
    // no meio da venda. A rajada vira a execução inicial mais uma final com o estado final.
    it('collapses a burst into one leading and one trailing run', () => {
        const onSync = vi.fn()
        const { emit } = mount(['cultivars'], onSync)

        for (let id = 1; id <= 20; id += 1) {
            emit(event(id, 'cultivars'))
            act(() => { vi.advanceTimersByTime(10) })
        }

        expect(onSync).toHaveBeenCalledTimes(1)

        act(() => { vi.advanceTimersByTime(SYNC_COALESCE_MS) })

        expect(onSync).toHaveBeenCalledTimes(2)
    })

    it('runs a later isolated event on its own leading edge', () => {
        const onSync = vi.fn()
        const { emit } = mount(['cultivars'], onSync)

        emit(event(1, 'cultivars'))
        act(() => { vi.advanceTimersByTime(SYNC_COALESCE_MS) })
        emit(event(2, 'cultivars'))

        expect(onSync).toHaveBeenCalledTimes(2)
    })

    // O callback fecha sobre estado do provider que muda a cada render, então um
    // obsoleto sincronizaria contra a marca de sessão errada.
    it('calls the newest callback on the trailing run', () => {
        const first = vi.fn()
        const second = vi.fn()
        let onSync = first
        const view = renderHook(() => useEntitySync(['cultivars'], onSync), { wrapper })

        currentEvent = event(1, 'cultivars')
        act(() => view.rerender())
        currentEvent = event(2, 'cultivars')
        act(() => view.rerender())
        onSync = second
        act(() => view.rerender())

        act(() => { vi.advanceTimersByTime(SYNC_COALESCE_MS) })

        expect(first).toHaveBeenCalledTimes(1)
        expect(second).toHaveBeenCalledTimes(1)
    })

    it('drops a pending trailing run when the consumer unmounts', () => {
        const onSync = vi.fn()
        const { emit, unmount } = mount(['cultivars'], onSync)

        emit(event(1, 'cultivars'))
        emit(event(2, 'cultivars'))
        unmount()
        act(() => { vi.advanceTimersByTime(SYNC_COALESCE_MS) })

        expect(onSync).toHaveBeenCalledTimes(1)
    })
})
