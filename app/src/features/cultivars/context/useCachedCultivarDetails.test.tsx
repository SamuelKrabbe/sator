import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCachedCultivarDetails } from './useCachedCultivarDetails'

const { getCached } = vi.hoisted(() => ({ getCached: vi.fn() }))
vi.mock('@/features/cultivars/storage', () => ({ getCachedDetailsByCultivarID: getCached }))

beforeEach(() => getCached.mockReset())

describe('useCachedCultivarDetails', () => {
    it('reads the cultivar from the cache', async () => {
        getCached.mockResolvedValue({ id: 'd1', cultivar_id: 'c1' })
        const { result } = renderHook(() => useCachedCultivarDetails('c1'))

        await waitFor(() => expect(result.current?.id).toBe('d1'))
        expect(getCached).toHaveBeenCalledWith('c1')
    })

    it("never shows the previous cultivar's details under the next", async () => {
        let release: (value: unknown) => void = () => {}
        const second = new Promise((resolve) => { release = resolve })
        getCached.mockImplementation((id: string) => (id === 'c1' ? Promise.resolve({ id: 'd1', cultivar_id: 'c1' }) : second))
        const { result, rerender } = renderHook(({ id }) => useCachedCultivarDetails(id), { initialProps: { id: 'c1' } })
        await waitFor(() => expect(result.current?.id).toBe('d1'))

        rerender({ id: 'c2' })
        expect(result.current).toBeNull()

        release({ id: 'd2', cultivar_id: 'c2' })
        await waitFor(() => expect(result.current?.id).toBe('d2'))
    })

    it('is null with no cultivar', () => {
        const { result } = renderHook(() => useCachedCultivarDetails(undefined))

        expect(result.current).toBeNull()
        expect(getCached).not.toHaveBeenCalled()
    })
})
