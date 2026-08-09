import { useEffect } from 'react'
import { toaster } from '@/components/ui'
import { registerServiceWorker } from '@/lib/pwa'
import { useLanguage } from '@/i18n'

const TOAST_ID = 'sw-update'

/** Registers the service worker and offers the reload once a build is waiting. */
export function UpdatePrompt() {
    const { t } = useLanguage()

    useEffect(() => {
        return registerServiceWorker((activate) => {
            toaster.create({
                id: TOAST_ID,
                title: t('common.updateAvailableTitle'),
                description: t('common.updateAvailableDescription'),
                type: 'info',
                // The user decides when the page reloads under them; a timed
                // dismissal would drop the only affordance for taking the
                // update at all.
                duration: Number.POSITIVE_INFINITY,
                closable: true,
                action: { label: t('common.updateAction'), onClick: activate },
            })
        })
    }, [t])

    return null
}
