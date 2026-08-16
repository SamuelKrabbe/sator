const SW_URL = '/sw.js'
// A field device can stay on one open tab for a whole day; without a poll the
// only update check is a cold navigation.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
// How long to wait for the new worker to take over before reloading anyway.
// Android freezes a backgrounded PWA and can drop the worker the prompt was
// raised against, which left the update button doing nothing at all.
const ACTIVATION_TIMEOUT_MS = 3000

export type ActivateUpdate = () => void

/**
 * Tells whichever worker is currently waiting to take over, then falls back to
 * reloading if it never does.
 *
 * The registration is looked up again at click time rather than captured when
 * the prompt was raised: on Android the app is frozen while backgrounded, and
 * the worker the prompt was raised against can be gone by the time the button
 * is pressed — posting to it then silently does nothing, which is exactly how
 * this failed on a real phone while working on desktop.
 */
async function activateWaitingWorker(reload: () => void): Promise<void> {
    try {
        const registration = await navigator.serviceWorker.getRegistration('/')
        if (!registration) {
            reload()
            return
        }

        // A frozen tab can miss the updatefound that would have surfaced a
        // newer worker, so ask once before giving up on finding one.
        if (!registration.waiting) {
            await registration.update()
        }

        const waiting = registration.waiting ?? registration.installing
        if (!waiting) {
            reload()
            return
        }

        if (waiting.state === 'installed') {
            waiting.postMessage({ type: 'SKIP_WAITING' })
        } else {
            // Still installing: it cannot skip waiting yet, so ask as soon as
            // it can.
            waiting.addEventListener('statechange', () => {
                if (waiting.state === 'installed') waiting.postMessage({ type: 'SKIP_WAITING' })
            })
        }

        // controllerchange normally reloads. If the worker never takes over,
        // the user pressed a button that did nothing — reload regardless, so
        // the next navigation at least picks up the new build.
        window.setTimeout(reload, ACTIVATION_TIMEOUT_MS)
    } catch (error) {
        console.error('Service worker activation failed', error)
        reload()
    }
}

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
                    onUpdateReady(() => void activateWaitingWorker(reloadOnce))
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
