import { describe, expect, it } from 'vitest'
import { toaster } from './toaster-instance'

describe('toaster', () => {
  // M3 snackbars sit at the bottom, as in app/; at the top they covered the header actions.
  it('places toasts at the bottom, clear of the navigation bar', () => {
    expect(toaster.attrs.placement).toBe('bottom')
    expect(toaster.attrs.offsets).toMatchObject({ bottom: expect.stringContaining('--toast-bottom') })
  })
})
