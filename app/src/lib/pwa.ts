const SW_URL = '/sw.js'
// A field device can stay on one open tab for a whole day; without a poll the
// only update check is a cold navigation.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

export type ActivateUpdate = () => void

/**
 * Registers the Workbox service worker and reports a waiting one.
 *
 * The worker deliberately does not skip waiting on its own: taking over
 * mid-session swaps the precache under a page whose lazy chunks are already
 * resolved to the old hashes. It waits until `activate` is called, then the
 * `controllerchange` reload brings the whole page up on the new build.
 *
 * Returns a cleanup function; no-ops where service workers are unavailable.
 */
export function registerServiceWorker(onUpdateReady: (activate: ActivateUpdate) => void): () => void {
    if (!('serviceWorker' in navigator)) return () => { }
    // The dev server serves no /sw.js, so registering there only logs a 404.
    if (import.meta.env.DEV) return () => { }

    let disposed = false
    let intervalId: number | undefined
    let onVisibilityChange: (() => void) | undefined

    const reloadOnce = (() => {
        let reloading = false
        return () => {
            if (reloading) return
            reloading = true
            window.location.reload()
        }
    })()

    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce)

    void navigator.serviceWorker
        .register(SW_URL, { scope: '/' })
        .then((registration) => {
            if (disposed) return

            const notifyIfWaiting = () => {
                // No controller means this is the very first install — there is
                // no old build on screen to replace, so there is nothing to
                // prompt about.
                if (registration.waiting && navigator.serviceWorker.controller) {
                    onUpdateReady(() => registration.waiting?.postMessage({ type: 'SKIP_WAITING' }))
                }
            }

            notifyIfWaiting()

            registration.addEventListener('updatefound', () => {
                const installing = registration.installing
                if (!installing) return
                installing.addEventListener('statechange', () => {
                    if (installing.state === 'installed') notifyIfWaiting()
                })
            })

            intervalId = window.setInterval(() => void registration.update(), UPDATE_CHECK_INTERVAL_MS)

            onVisibilityChange = () => {
                if (document.visibilityState === 'visible') void registration.update()
            }
            document.addEventListener('visibilitychange', onVisibilityChange)
        })
        .catch((error: unknown) => {
            // A failed registration only costs offline support, so it must not
            // take the app down with it — but it must not be silent either.
            console.error('Service worker registration failed', error)
        })

    return () => {
        disposed = true
        navigator.serviceWorker.removeEventListener('controllerchange', reloadOnce)
        if (intervalId !== undefined) window.clearInterval(intervalId)
        if (onVisibilityChange) document.removeEventListener('visibilitychange', onVisibilityChange)
    }
}
