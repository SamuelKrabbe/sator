import { describe, expect, it } from 'vitest'
import { toaster } from './toaster-instance'

describe('toaster', () => {
  // Snackbars do M3 ficam embaixo; no topo cobriam os botões de Histórico e Conta.
  it('places toasts at the bottom, clear of the navigation bar', () => {
    expect(toaster.attrs.placement).toBe('bottom')
    expect(toaster.attrs.offsets).toMatchObject({ bottom: expect.stringContaining('--toast-bottom') })
  })
})
