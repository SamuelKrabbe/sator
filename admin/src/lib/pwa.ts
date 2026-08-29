const SW_URL = '/sw.js'
// A field device can stay on one open tab for a whole day; without a poll the
// only update check is a cold navigation.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
// Generous on purpose: a phone on mobile data may still be precaching, and
// reloading early just serves the old build again.
const INSTALL_TIMEOUT_MS = 15000
// A live worker activates in well under a second; a frozen one never answers at
// all, measured on a real device against both one message and four.
const ACTIVATION_TIMEOUT_MS = 4000
// One attempt per document: a worker that cannot activate would otherwise cost a
// reload on every launch of the same session.
const UPDATE_RELOAD_KEY = 'pwa-update-reload'

function markUpdateReload(): void {
    try {
        sessionStorage.setItem(UPDATE_RELOAD_KEY, '1')
    } catch (error) {
        // Storage can be refused outright; the cost is one extra reload.
        console.warn('Could not flag the update reload', error)
    }
}

function alreadyReloadedThisSession(): boolean {
    try {
        return sessionStorage.getItem(UPDATE_RELOAD_KEY) !== null
    } catch (error) {
        console.warn('Could not read the update reload flag', error)
        return false
    }
}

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

// Hands over to the build already downloaded and reloads onto it. Reloading only
// once the worker reports `activated` matters: a timed reload came back on the
// old precache and re-offered the same update forever.
async function applyWaitingWorker(worker: ServiceWorker, reload: () => void): Promise<void> {
    try {
        // A worker still precaching cannot skip waiting yet.
        const installed = await Promise.race([reaches(worker, 'installed'), after(INSTALL_TIMEOUT_MS)])
        if (installed === 'timeout') {
            console.error('Service worker did not finish installing; staying on this build')
            return
        }

        worker.postMessage({ type: 'SKIP_WAITING' })

        const activated = await Promise.race([reaches(worker, 'activated'), after(ACTIVATION_TIMEOUT_MS)])
        if (activated === 'timeout') {
            // Measured on a real Android device: a worker the OS froze receives
            // nothing, so this is the path a frozen app actually updates through.
            console.error('Service worker ignored SKIP_WAITING; dropping it and reloading')
            await discardAndReload(reload)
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

// The worker never skips waiting on its own: taking over mid-session swaps the
// precache under a page whose lazy chunks resolve to the old hashes.
//
// So a new build is applied at startup and never later. The people using this are
// selling to a farmer with the app open; a reload mid-visit would drop the screen
// they are showing, and a prompt would ask them to care about something that is
// not their job. Whatever installs while the app is open takes over on the next
// launch, which on a phone comes soon enough.
export function registerServiceWorker(): () => void {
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

    navigator.serviceWorker.addEventListener('controllerchange', reloadOnce)

    void navigator.serviceWorker
        .register(SW_URL, { scope: '/' })
        .then((registration) => {
            if (disposed) return

            // The reload this would perform already happened once in this session:
            // a worker that cannot activate must not cost one on every launch.
            const waiting = registration.waiting
            if (waiting && !alreadyReloadedThisSession()) void applyWaitingWorker(waiting, reloadOnce)

            // Downloads the next build in the background so the next launch has it
            // ready. Nothing here takes over the running document.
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
