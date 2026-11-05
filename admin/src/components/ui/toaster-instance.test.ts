import { describe, expect, it } from 'vitest'
import { toaster } from './toaster-instance'

describe('toaster', () => {
  // Snackbars M3 ficam embaixo, como no app/; no topo cobriam as ações do header.
  it('places toasts at the bottom, clear of the navigation bar', () => {
    expect(toaster.attrs.placement).toBe('bottom')
    expect(toaster.attrs.offsets).toMatchObject({ bottom: expect.stringContaining('--toast-bottom') })
  })
})
