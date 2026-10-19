import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toaster } from './toaster-instance'
import { dismissSnackbar, dismissUndoToastOutside, showSnackbar, showUndoToast } from './undoToast'

let nextId = 0

beforeEach(() => {
  nextId = 0
  vi.spyOn(toaster, 'create').mockImplementation(() => `toast-${++nextId}`)
  vi.spyOn(toaster, 'dismiss').mockImplementation(() => {})
  window.history.pushState({}, '', '/')
})

afterEach(() => {
  // A leftover pending toast from one test must not leak into the next.
  dismissUndoToastOutside('/never')
  vi.restoreAllMocks()
})

const raise = (onUndo = vi.fn()) =>
  showUndoToast({ title: 'Removido', actionLabel: 'Desfazer', onUndo })

describe('showUndoToast', () => {
  it('shows a 6s closable toast whose action runs onUndo', () => {
    const onUndo = vi.fn()
    raise(onUndo)

    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Removido',
        duration: 6000,
        closable: true,
        action: expect.objectContaining({ label: 'Desfazer' }),
      }),
    )
    const { action } = vi.mocked(toaster.create).mock.calls[0][0]
    action!.onClick()
    expect(onUndo).toHaveBeenCalledTimes(1)
  })

  it('a second undo toast dismisses the first', () => {
    raise()
    raise()

    expect(toaster.dismiss).toHaveBeenCalledWith('toast-1')
    expect(toaster.dismiss).not.toHaveBeenCalledWith('toast-2')
  })
})

describe('showSnackbar', () => {
  it('shows a plain closable toast with no action', () => {
    showSnackbar('Cálculo fixado')

    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Cálculo fixado', closable: true }),
    )
    expect(vi.mocked(toaster.create).mock.calls[0][0]).not.toHaveProperty('action')
  })

  it('replaces a pending undo toast, and is replaced by the next one', () => {
    raise()
    showSnackbar('Cálculo fixado')
    expect(toaster.dismiss).toHaveBeenCalledWith('toast-1')

    raise()
    expect(toaster.dismiss).toHaveBeenCalledWith('toast-2')
  })
})

describe('dismissUndoToastOutside', () => {
  it('keeps a toast raised on the same path', () => {
    window.history.pushState({}, '', '/')
    raise()
    vi.mocked(toaster.dismiss).mockClear()

    dismissUndoToastOutside('/')

    expect(toaster.dismiss).not.toHaveBeenCalled()
  })

  // The undo closure writes into a hook instance that unmounts with its route,
  // so after leaving the route it would silently do nothing.
  it('dismisses a toast raised on another path', () => {
    window.history.pushState({}, '', '/comparison')
    raise()

    dismissUndoToastOutside('/')

    expect(toaster.dismiss).toHaveBeenCalledWith('toast-1')
  })

  it('dismisses once: a second call finds nothing pending', () => {
    window.history.pushState({}, '', '/comparison')
    raise()

    dismissUndoToastOutside('/')
    dismissUndoToastOutside('/')

    expect(toaster.dismiss).toHaveBeenCalledTimes(1)
  })
})

describe('dismissSnackbar', () => {
  it('takes down the pending toast once, and is a no-op with none pending', () => {
    raise()

    dismissSnackbar()
    dismissSnackbar()

    expect(toaster.dismiss).toHaveBeenCalledTimes(1)
    expect(toaster.dismiss).toHaveBeenCalledWith('toast-1')
  })
})
