import { useEffect } from 'react'
import { toaster } from '@/components/ui'
import { registerServiceWorker } from '@/lib/pwa'
import { useLanguage } from '@/i18n'

const TOAST_ID = 'sw-update'
const PROGRESS_TOAST_ID = 'sw-updating'
const FAILURE_TOAST_ID = 'sw-update-failed'

/** Registers the service worker and offers the reload once a build is waiting. */
export function UpdatePrompt() {
    const { t } = useLanguage()

    useEffect(() => {
        return registerServiceWorker(
            (activate) => {
                toaster.create({
                    id: TOAST_ID,
                    title: t('common.updateAvailableTitle'),
                    description: t('common.updateAvailableDescription'),
                    type: 'info',
                    // The user decides when the page reloads; a timed dismissal drops the only way to
                    // take the update.
                    duration: Number.POSITIVE_INFINITY,
                    closable: true,
                    action: {
                        label: t('common.updateAction'),
                        onClick: () => {
                            // A worker the phone froze can take ten seconds to answer, and
                            // the tap already dismissed this toast: with nothing in its
                            // place the button reads as having done nothing.
                            toaster.create({
                                id: PROGRESS_TOAST_ID,
                                title: t('common.updatingTitle'),
                                description: t('common.updatingDescription'),
                                type: 'loading',
                                duration: Number.POSITIVE_INFINITY,
                            })
                            activate()
                        },
                    },
                })
            },
            (why) => {
                toaster.dismiss(PROGRESS_TOAST_ID)
                // Without this the update button reads as doing nothing at all.
                toaster.create({
                    id: FAILURE_TOAST_ID,
                    title: t('common.updateFailedTitle'),
                    description: t('common.updateFailedDescription', { reason: why }),
                    type: 'error',
                    duration: 8000,
                    closable: true,
                })
            },
        )
    }, [t])

    return null
}
