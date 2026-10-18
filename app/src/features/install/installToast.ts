import { toaster } from '@/components/ui'
import type { DictKey } from '@/i18n'
import { getInstallSnapshot, requestInstall } from './installPrompt'

const SHOWN_KEY = 'sator-install-toast-shown'

type Translate = (key: DictKey) => string

// Once per device, after the first calculation: web.dev's engagement-then-ask timing.
// The flag is set on show, not on dismiss, and an unwritable flag means no toast at
// all, or a blocked storage would repeat it on every calculation.
export function maybeOfferInstall(t: Translate): void {
  if (getInstallSnapshot().availability === null) return
  try {
    if (localStorage.getItem(SHOWN_KEY) !== null) return
    localStorage.setItem(SHOWN_KEY, '1')
  } catch (err) {
    console.warn('[install] Could not use the install-toast flag:', err)
    return
  }
  toaster.create({
    title: t('install.toast'),
    type: 'info',
    duration: 10000,
    closable: true,
    action: { label: t('install.action'), onClick: requestInstall },
  })
}
