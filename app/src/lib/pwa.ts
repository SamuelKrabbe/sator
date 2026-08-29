const SW_URL = '/sw.js'
// A field device can stay on one open tab for a whole day; without a poll the
// only update check is a cold navigation.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
// Generous on purpose: a phone on mobile data may still be precaching, and
// reloading early just serves the old build again.
const INSTALL_TIMEOUT_MS = 15000
// A live worker activates in well under a second; a frozen one never does, and
// fifteen seconds of silence was the whole reason the button read as dead.
const ACTIVATION_TIMEOUT_MS = 4000
// Our own update reload starts while the new worker is still activating, so the
// document it lands on is uncontrolled and sees `active` change under it. Without
// this flag the takeover check re-offered the build already on screen.
const UPDATE_RELOAD_KEY = 'pwa-update-reload'
// The activation being covered for lands in seconds; anything later is a real build.
const UPDATE_RELOAD_GRACE_MS = 30000

function markUpdateReload(): void {
    try {
        sessionStorage.setItem(UPDATE_RELOAD_KEY, '1')
    } catch (error) {
        // Storage can be refused outright; the cost is one repeated prompt.
        console.warn('Could not flag the update reload', error)
    }
}

function consumeUpdateReload(): boolean {
    try {
        const flagged = sessionStorage.getItem(UPDATE_RELOAD_KEY) !== null
        sessionStorage.removeItem(UPDATE_RELOAD_KEY)
        return flagged
    } catch (error) {
        console.warn('Could not read the update reload flag', error)
        return false
    }
}

export type ActivateUpdate = () => void

/** Why an update the user asked for did not land, reported so it is not silent. */
export type UpdateFailure = 'install-timeout' | 'activate-timeout' | 'error'

// Last resort when the waiting worker will not take over: drop the registration
// and reload, which is what clearing site data by hand used to do. The next load
// precaches again from scratch, so it costs one download, not offline support.
async function discardAndReload(reload: () => void): Promise<void> {
    try {
        const registration = await navigator.serviceWorker.getRegistration('/')
        await registration?.unregister()
    } catch (error) {
        console.error('Could not drop the stuck service worker', error)
    }
    reload()
}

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

// Reloads only once the new worker has taken over: a timed reload came back on
// the old precache and re-offered the same update forever.
async function activateWaitingWorker(reload: () => void, onFailure: (why: UpdateFailure) => void): Promise<void> {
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
        const installed = await Promise.race([reaches(worker, 'installed'), after(INSTALL_TIMEOUT_MS)])
        if (installed === 'timeout') {
            console.error('Service worker did not finish installing; keeping the update prompt')
            onFailure('install-timeout')
            return
        }

        worker.postMessage({ type: 'SKIP_WAITING' })

        const activated = await Promise.race([reaches(worker, 'activated'), after(ACTIVATION_TIMEOUT_MS)])
        if (activated === 'timeout') {
            // A worker the phone froze answers nothing — not the first message and not
            // a fourth one twelve seconds later, both measured on a real device. So the
            // wait is short and the fallback is where a frozen app actually updates.
            console.error('Service worker ignored SKIP_WAITING; dropping it and reloading')
            onFailure('activate-timeout')
            await discardAndReload(reload)
            return
        }

        // controllerchange normally gets here first; this covers the case
        // where the page was never controlled to begin with.
        reload()
    } catch (error) {
        console.error('Service worker activation failed', error)
        onFailure('error')
        reload()
    }
}

// The worker never skips waiting on its own: taking over mid-session swaps the
// precache under a page whose lazy chunks resolve to the old hashes.
export function registerServiceWorker(
    onUpdateReady: (activate: ActivateUpdate) => void,
    // Both timeouts below leave the app on the old build with the prompt still
    // up, which reads as the button doing nothing unless it is reported.
    onUpdateFailed: (why: UpdateFailure) => void = () => { },
): () => void {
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
            markUpdateReload()
            window.location.reload()
        }
    })()

    // Swallows exactly one prompt on the document our own update reload produced.
    // Anything after the grace window is a genuinely newer build.
    let ignoreUpdateReload = consumeUpdateReload()
    if (ignoreUpdateReload) window.setTimeout(() => { ignoreUpdateReload = false }, UPDATE_RELOAD_GRACE_MS)

    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce)

    void navigator.serviceWorker
        .register(SW_URL, { scope: '/' })
        .then((registration) => {
            if (disposed) return

            // The worker this document is running against. Anything newer than it
            // means what is on screen is already stale.
            const workerAtLoad = registration.active

            const notifyIfWaiting = () => {
                // Deliberately not gated on navigator.serviceWorker.controller: a page
                // loaded while the first worker was still installing is uncontrolled for
                // its whole life, and on a standalone PWA that document lives for days.
                // Gating on it left such a page unable to ever be offered an update.
                const held = registration.waiting
                // With no controlled client to wait for, a new worker activates instead
                // of waiting — the page is just as stale, and nothing else reports it.
                const tookOver = workerAtLoad && registration.active !== workerAtLoad ? registration.active : null
                // Our own update reload lands with the new worker still settling — held
                // behind the unregister fallback's fresh registration, or taking over a
                // moment later. Both describe the build already on screen.
                if ((held || tookOver) && ignoreUpdateReload) {
                    ignoreUpdateReload = false
                    return
                }
                if (held || tookOver) {
                    onUpdateReady(() => void activateWaitingWorker(reloadOnce, onUpdateFailed))
                }
            }

            notifyIfWaiting()

            registration.addEventListener('updatefound', () => {
                const installing = registration.installing
                if (!installing) return
                installing.addEventListener('statechange', () => {
                    if (installing.state === 'installed' || installing.state === 'activated') notifyIfWaiting()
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
