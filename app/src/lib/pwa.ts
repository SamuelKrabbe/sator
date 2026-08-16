const SW_URL = '/sw.js'
// A field device can stay on one open tab for a whole day; without a poll the
// only update check is a cold navigation.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
// How long to wait for the new worker to take over. Generous on purpose: a
// phone on mobile data can still be precaching megabytes when the button is
// pressed, and reloading before the worker activates just serves the old
// build again — which looked like an update that silently did nothing.
const ACTIVATION_TIMEOUT_MS = 15000

export type ActivateUpdate = () => void

/** Resolves once the worker reaches `state`, or immediately if it is past it. */
function reaches(worker: ServiceWorker, state: ServiceWorkerState): Promise<void> {
    const order: ServiceWorkerState[] = ['parsed', 'installing', 'installed', 'activating', 'activated', 'redundant']
    if (order.indexOf(worker.state) >= order.indexOf(state)) return Promise.resolve()

    return new Promise((resolve) => {
        const onChange = () => {
            if (order.indexOf(worker.state) < order.indexOf(state)) return
            worker.removeEventListener('statechange', onChange)
            resolve()
        }
        worker.addEventListener('statechange', onChange)
    })
}

function after(ms: number): Promise<'timeout'> {
    return new Promise((resolve) => window.setTimeout(() => resolve('timeout'), ms))
}

/**
 * Hands over to the waiting worker, and reloads only once it has actually
 * taken over.
 *
 * The registration is looked up again at click time rather than captured when
 * the prompt was raised: on Android the app is frozen while backgrounded, and
 * the worker the prompt was raised against can be gone by the time the button
 * is pressed.
 *
 * Reloading on a timer instead of on activation is what made this look like it
 * worked while doing nothing: the page came back on the old worker's precache,
 * found the same build still waiting, and offered the update again — forever.
 * A failed handover now leaves the prompt up rather than faking a refresh.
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
        if (!registration.waiting && !registration.installing) {
            await registration.update()
        }

        const worker = registration.waiting ?? registration.installing
        if (!worker) {
            reload()
            return
        }

        // A worker still precaching cannot skip waiting yet.
        const installed = await Promise.race([reaches(worker, 'installed'), after(ACTIVATION_TIMEOUT_MS)])
        if (installed === 'timeout') {
            console.error('Service worker did not finish installing; keeping the update prompt')
            return
        }

        worker.postMessage({ type: 'SKIP_WAITING' })

        const activated = await Promise.race([reaches(worker, 'activated'), after(ACTIVATION_TIMEOUT_MS)])
        if (activated === 'timeout') {
            console.error('Service worker never activated; keeping the update prompt')
            return
        }

        // controllerchange normally gets here first; this covers the case
        // where the page was never controlled to begin with.
        reload()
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
