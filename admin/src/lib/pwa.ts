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
// One attempt per session, or a worker that cannot activate costs a reload per launch.
// Cleared once a startup finds nothing waiting, or a days-long document stays capped.
const UPDATE_RELOAD_KEY = 'pwa-update-reload'
// Android resumes a frozen PWA into the same document, so startup can be days away.
// Back after this long is the next visit, not a switch to WhatsApp mid-demo.
const RESUME_APPLY_AFTER_MS = 30 * 60 * 1000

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

function clearUpdateReload(): void {
    try {
        sessionStorage.removeItem(UPDATE_RELOAD_KEY)
    } catch {
        // Unreadable storage already reported by the reader above.
    }
}

// Last resort when the waiting worker will not take over, as clearing site data by hand
// was: the next load precaches from scratch, costing one download, not offline support.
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

// Reloads only once the worker reports `activated`: a timed reload came back on the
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

// Startup's update deletes the old precache under a document still running the old build,
// and the host answers a missing chunk with index.html. Its next lazy import cannot load.
const CHUNK_RELOAD_KEY = 'pwa-chunk-reload'

export function reloadOnStaleChunk(): () => void {
    const onPreloadError = () => {
        try {
            // A second failure after the reload is not a stale build; the error boundary shows it.
            if (sessionStorage.getItem(CHUNK_RELOAD_KEY) !== null) return
            sessionStorage.setItem(CHUNK_RELOAD_KEY, '1')
        } catch (error) {
            console.warn('Could not flag the chunk reload', error)
            return
        }
        window.location.reload()
    }
    window.addEventListener('vite:preloadError', onPreloadError)
    return () => window.removeEventListener('vite:preloadError', onPreloadError)
}

// Applied at startup or on a long-absence resume, never mid-visit and never by prompt:
// users sell with the app open. app/README.md, "Service worker updates".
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

            const apply = () => {
                const waiting = registration.waiting
                if (!waiting) {
                    // Nothing pending: this document is current, so the next one is
                    // free to spend a reload again.
                    clearUpdateReload()
                    return
                }
                // The reload this would perform already happened once in this session:
                // a worker that cannot activate must not cost one every time.
                if (!alreadyReloadedThisSession()) void applyWaitingWorker(waiting, reloadOnce)
            }

            apply()

            // Downloads the next build in the background. Nothing here takes over a
            // document that is on screen.
            intervalId = window.setInterval(() => void registration.update(), UPDATE_CHECK_INTERVAL_MS)

            let hiddenSince: number | null = null
            onVisibilityChange = () => {
                if (document.visibilityState === 'hidden') {
                    hiddenSince = Date.now()
                    return
                }
                // A return after a long absence is the next visit, so it applies like a startup.
                const away = hiddenSince === null ? 0 : Date.now() - hiddenSince
                hiddenSince = null
                void registration
                    .update()
                    // The check runs on whatever the phone had a moment ago; offline it
                    // fails and the worker already downloaded is still the one to apply.
                    .catch((error: unknown) => console.warn('Update check failed', error))
                    .then(() => {
                        if (away >= RESUME_APPLY_AFTER_MS) apply()
                    })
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
