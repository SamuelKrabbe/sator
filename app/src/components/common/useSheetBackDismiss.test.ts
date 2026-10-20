import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { useSheetBackDismiss } from './useSheetBackDismiss'

const sheetKey = () => (window.history.state as { sheetKey?: string } | null)?.sheetKey

function popped() {
  return new Promise<void>((resolve) => window.addEventListener('popstate', () => resolve(), { once: true }))
}

describe('useSheetBackDismiss', () => {
  afterEach(() => window.history.replaceState(null, ''))

  it('gives an open sheet its own history entry and closes it on back', async () => {
    const onDismiss = vi.fn()
    renderHook(() => useSheetBackDismiss(true, onDismiss))
    expect(sheetKey()).toBeDefined()

    window.history.back()
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
  })

  it('removes its entry when closed another way, without dismissing again', async () => {
    const onDismiss = vi.fn()
    const { rerender } = renderHook(({ open }) => useSheetBackDismiss(open, onDismiss), { initialProps: { open: true } })
    const done = popped()

    rerender({ open: false })
    await done
    expect(sheetKey()).toBeUndefined()
    expect(onDismiss).not.toHaveBeenCalled()
  })

  it('closes only the top sheet of a stack', async () => {
    const below = vi.fn()
    const top = vi.fn()
    renderHook(() => useSheetBackDismiss(true, below))
    renderHook(() => useSheetBackDismiss(true, top))

    window.history.back()
    await waitFor(() => expect(top).toHaveBeenCalledTimes(1))
    expect(below).not.toHaveBeenCalled()
  })

  // A sheet action that navigates pushes the route first; going back then would undo it.
  it('leaves history alone when a navigation already sits above its entry', () => {
    const { rerender } = renderHook(({ open }) => useSheetBackDismiss(open, vi.fn()), { initialProps: { open: true } })
    window.history.pushState({ route: 'next' }, '')
    const back = vi.spyOn(window.history, 'back')

    rerender({ open: false })
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })
})
