import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toaster } from '@/components/ui'
import { dictionaries } from '@/i18n'
import type { InstallAvailability } from './installPrompt'
import { maybeOfferInstall } from './installToast'

const { snapshot, requestInstall } = vi.hoisted(() => ({
  snapshot: { current: { availability: null as InstallAvailability, iosStepsOpen: false } },
  requestInstall: vi.fn(),
}))

vi.mock('./installPrompt', () => ({
  getInstallSnapshot: () => snapshot.current,
  requestInstall,
}))

const t = ((key: string) => {
  const [section, prop] = key.split('.') as ['install', 'toast' | 'action']
  return dictionaries.pt[section][prop]
}) as Parameters<typeof maybeOfferInstall>[0]

function setAvailability(availability: InstallAvailability) {
  snapshot.current = { availability, iosStepsOpen: false }
}

beforeEach(() => {
  localStorage.clear()
  requestInstall.mockClear()
  setAvailability(null)
  vi.spyOn(toaster, 'create').mockImplementation(() => '')
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('maybeOfferInstall', () => {
  it('shows once with an Instalar action, 10s, closable', () => {
    setAvailability('prompt')
    maybeOfferInstall(t)
    maybeOfferInstall(t)

    expect(toaster.create).toHaveBeenCalledTimes(1)
    expect(toaster.create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Instale o app para abrir direto da tela inicial',
        duration: 10000,
        closable: true,
        action: expect.objectContaining({ label: 'Instalar' }),
      }),
    )
  })

  it('the action requests the install', () => {
    setAvailability('prompt')
    maybeOfferInstall(t)
    const { action } = vi.mocked(toaster.create).mock.calls[0][0] as { action: { onClick: () => void } }
    action.onClick()
    expect(requestInstall).toHaveBeenCalledTimes(1)
  })

  it('never shows when install is unavailable, and does not spend the flag', () => {
    maybeOfferInstall(t)
    expect(toaster.create).not.toHaveBeenCalled()

    setAvailability('prompt')
    maybeOfferInstall(t)
    expect(toaster.create).toHaveBeenCalledTimes(1)
  })

  it('iOS availability shows it, and the action goes to requestInstall for the steps', () => {
    setAvailability('ios')
    maybeOfferInstall(t)
    expect(toaster.create).toHaveBeenCalledTimes(1)
    const { action } = vi.mocked(toaster.create).mock.calls[0][0] as { action: { onClick: () => void } }
    action.onClick()
    expect(requestInstall).toHaveBeenCalledTimes(1)
  })

  it('sets the flag when it shows, so a dismissed toast never returns', () => {
    setAvailability('prompt')
    maybeOfferInstall(t)
    expect(localStorage.getItem('sator-install-toast-shown')).not.toBeNull()
  })

  it('a throwing localStorage shows nothing and warns', () => {
    setAvailability('prompt')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    maybeOfferInstall(t)
    maybeOfferInstall(t)
    expect(toaster.create).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })

  it('a flag that cannot be written shows nothing, or the toast would repeat every calculation', () => {
    setAvailability('prompt')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    maybeOfferInstall(t)
    expect(toaster.create).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })
})
