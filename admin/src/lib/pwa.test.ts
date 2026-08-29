import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerServiceWorker } from './pwa'

// Covers what broke on a real phone: the worker captured when the prompt was
// raised is gone by the time the button is pressed.

interface FakeWorker {
    state: string
    postMessage: ReturnType<typeof vi.fn>
    addEventListener: ReturnType<typeof vi.fn>
    removeEventListener: ReturnType<typeof vi.fn>
    /** Drives the worker through its lifecycle the way the browser would. */
    advance: (state: string) => void
}

function worker(state = 'installed'): FakeWorker {
    const listeners: Array<() => void> = []
    const w: FakeWorker = {
        state,
        postMessage: vi.fn(),
        addEventListener: vi.fn((_: string, fn: () => void) => listeners.push(fn)),
        removeEventListener: vi.fn(),
        advance: (next: string) => {
            w.state = next
            listeners.forEach((fn) => fn())
        },
    }
    // The real worker activates when it is told to skip waiting.
    w.postMessage.mockImplementation(() => w.advance('activated'))
    return w
}

let registration: {
    waiting: FakeWorker | null
    installing: FakeWorker | null
    active: FakeWorker | null
    addEventListener: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
    unregister: ReturnType<typeof vi.fn>
}
let reload: ReturnType<typeof vi.fn>

beforeEach(() => {
    vi.useFakeTimers()
    sessionStorage.clear()
    reload = vi.fn()
    Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...window.location, reload },
    })

    registration = {
        waiting: worker(),
        installing: null,
        active: worker('activated'),
        addEventListener: vi.fn(),
        update: vi.fn().mockResolvedValue(undefined),
        unregister: vi.fn().mockResolvedValue(true),
    }

    Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: {
            controller: {},
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            register: vi.fn().mockResolvedValue(registration),
            getRegistration: vi.fn().mockImplementation(async () => registration),
        },
    })
})

afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
})

let failures: string[]

async function prompt(): Promise<() => void> {
    vi.stubEnv('DEV', false)
    failures = []
    let activate: (() => void) | null = null
    registerServiceWorker((fn) => { activate = fn }, (why) => failures.push(why))
    await vi.waitFor(() => {
        if (!activate) throw new Error('no update prompt yet')
    })
    return activate!
}

// One waiting at prompt time, one installing at click time — the only way to reach
// the installing branch.
async function promptFromInstalling(installing: FakeWorker): Promise<() => void> {
    const waitingAtPromptTime = worker()
    registration.waiting = waitingAtPromptTime
    const activate = await prompt()
    registration.waiting = null
    registration.installing = installing
    return activate
}

describe('registerServiceWorker', () => {
    it('offers the update when a build is waiting behind a live controller', async () => {
        await expect(prompt()).resolves.toBeTypeOf('function')
    })

    it('posts to the worker waiting at click time, not the one captured at prompt time', async () => {
        const activate = await prompt()

        // A frozen PWA can detach the whole captured registration, so the stale object
        // keeps a worker that must never be used.
        const stale = registration.waiting!
        const fresh = worker()
        ;(navigator.serviceWorker.getRegistration as ReturnType<typeof vi.fn>).mockResolvedValue({
            ...registration,
            waiting: fresh,
        })

        activate()
        await vi.waitFor(() => {
            if (fresh.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })

        expect(fresh.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
        expect(stale.postMessage).not.toHaveBeenCalled()
    })

    it('asks for an update before giving up when nothing is waiting', async () => {
        const activate = await prompt()
        registration.waiting = null

        activate()
        await vi.waitFor(() => {
            if (registration.update.mock.calls.length === 0) throw new Error('not asked yet')
        })
        expect(registration.update).toHaveBeenCalled()
    })

    it('reloads once the worker has actually taken over', async () => {
        const activate = await prompt()

        activate()
        await vi.waitFor(() => {
            if (reload.mock.calls.length === 0) throw new Error('not reloaded yet')
        })
        expect(registration.waiting!.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    })

    it('posts SKIP_WAITING again when the first message is dropped', async () => {
        // Measured on a real device: a PWA Android froze answered nothing for the
        // whole timeout and only the unregister fallback landed the build, which
        // costs a full re-precache. A stopped worker takes a later message.
        const activate = await prompt()
        const waiting = registration.waiting!
        let posts = 0
        waiting.postMessage.mockImplementation(() => {
            posts += 1
            if (posts >= 2) waiting.advance('activated')
        })

        activate()
        await vi.advanceTimersByTimeAsync(9000)

        expect(posts).toBeGreaterThan(1)
        expect(registration.unregister).not.toHaveBeenCalled()
        expect(reload).toHaveBeenCalled()
    })

    it('drops a worker that ignores SKIP_WAITING and reloads without it', async () => {
        const activate = await prompt()
        // Measured on a real device: a stopped waiting worker never receives the
        // message. Leaving it there stranded the app on the old build with the
        // prompt already dismissed, and only clearing site data recovered it.
        registration.waiting!.postMessage.mockImplementation(() => { })

        activate()
        await vi.waitFor(() => {
            if (registration.waiting!.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })

        await vi.advanceTimersByTimeAsync(20000)
        expect(registration.unregister).toHaveBeenCalled()
        expect(reload).toHaveBeenCalled()
    })

    it('offers the update on a page that no worker controls', async () => {
        // A page loaded while the very first worker was installing never gets a
        // controller. Gating the prompt on one left it stuck on that build forever,
        // which on a real phone read as "the app never updates".
        ;(navigator.serviceWorker as unknown as { controller: unknown }).controller = null
        await expect(prompt()).resolves.toBeTypeOf('function')
    })

    it('offers the update when a new worker took over without waiting', async () => {
        // With no controlled client to wait for, the new worker activates straight
        // away: nothing is left in `waiting` to notice it by.
        const wasActive = worker('activated')
        registration.waiting = null
        registration.active = wasActive
        let activate: (() => void) | null = null
        vi.stubEnv('DEV', false)
        failures = []
        registerServiceWorker((fn) => { activate = fn }, (why) => failures.push(why))
        await vi.waitFor(() => {
            if (registration.addEventListener.mock.calls.length === 0) throw new Error('not registered yet')
        })
        expect(activate).toBeNull()

        // A newer worker replaces it, and the installing worker reports its own states.
        const installing = worker('installing')
        registration.installing = installing
        const updatefound = registration.addEventListener.mock.calls.find(([e]) => e === 'updatefound')?.[1]
        updatefound?.()
        registration.active = worker('activated')
        installing.advance('activated')

        await vi.waitFor(() => {
            if (!activate) throw new Error('no prompt yet')
        })
        expect(activate).toBeTypeOf('function')
    })

    it('stays quiet about the takeover its own update reload was waiting for', async () => {
        // Measured on a real device: the reload the update button triggers starts
        // while the new worker is still activating, so the fresh document is
        // uncontrolled and its active worker changes under it. The takeover check
        // then re-offered the build already on screen, which reads as a button that
        // dismissed the toast and did nothing.
        sessionStorage.setItem('pwa-update-reload', '1')
        ;(navigator.serviceWorker as unknown as { controller: unknown }).controller = null
        registration.waiting = null
        registration.active = worker('activated')
        let activate: (() => void) | null = null
        vi.stubEnv('DEV', false)
        registerServiceWorker((fn) => { activate = fn })
        await vi.waitFor(() => {
            if (registration.addEventListener.mock.calls.length === 0) throw new Error('not registered yet')
        })

        const installing = worker('installing')
        registration.installing = installing
        const updatefound = registration.addEventListener.mock.calls.find(([e]) => e === 'updatefound')?.[1]
        updatefound?.()
        registration.active = worker('activated')
        installing.advance('activated')

        await vi.advanceTimersByTimeAsync(1000)
        expect(activate).toBeNull()
    })

    it('stays quiet about a worker left waiting by its own update reload', async () => {
        // The unregister fallback reloads into a fresh registration, and the worker it
        // installs can sit in `waiting` for a moment. On the device that raised the
        // prompt again on a document already running the newest build.
        sessionStorage.setItem('pwa-update-reload', '1')
        ;(navigator.serviceWorker as unknown as { controller: unknown }).controller = null
        let activate: (() => void) | null = null
        vi.stubEnv('DEV', false)
        registerServiceWorker((fn) => { activate = fn })

        await vi.advanceTimersByTimeAsync(1000)
        expect(activate).toBeNull()
    })

    it('still offers a build that lands after the update reload has settled', async () => {
        sessionStorage.setItem('pwa-update-reload', '1')
        ;(navigator.serviceWorker as unknown as { controller: unknown }).controller = null
        registration.waiting = null
        registration.active = worker('activated')
        let activate: (() => void) | null = null
        vi.stubEnv('DEV', false)
        registerServiceWorker((fn) => { activate = fn })
        await vi.waitFor(() => {
            if (registration.addEventListener.mock.calls.length === 0) throw new Error('not registered yet')
        })

        // Long past the reload it was covering for: this one is a real new build.
        await vi.advanceTimersByTimeAsync(60000)

        const installing = worker('installing')
        registration.installing = installing
        const updatefound = registration.addEventListener.mock.calls.find(([e]) => e === 'updatefound')?.[1]
        updatefound?.()
        registration.active = worker('activated')
        installing.advance('activated')

        await vi.waitFor(() => {
            if (!activate) throw new Error('no prompt yet')
        })
        expect(activate).toBeTypeOf('function')
    })

    it('flags the reload it performs, so the next document knows why it started', async () => {
        const activate = await prompt()

        activate()
        await vi.waitFor(() => {
            if (reload.mock.calls.length === 0) throw new Error('not reloaded yet')
        })
        expect(sessionStorage.getItem('pwa-update-reload')).toBe('1')
    })

    it('stays quiet on a first install, when nothing on screen is stale', async () => {
        ;(navigator.serviceWorker as unknown as { controller: unknown }).controller = null
        registration.waiting = null
        registration.active = null
        let activate: (() => void) | null = null
        vi.stubEnv('DEV', false)
        registerServiceWorker((fn) => { activate = fn })
        await vi.waitFor(() => {
            if (registration.addEventListener.mock.calls.length === 0) throw new Error('not registered yet')
        })

        const installing = worker('installing')
        registration.installing = installing
        const updatefound = registration.addEventListener.mock.calls.find(([e]) => e === 'updatefound')?.[1]
        updatefound?.()
        registration.active = installing
        installing.advance('activated')

        await vi.advanceTimersByTimeAsync(1000)
        expect(activate).toBeNull()
    })

    it('reports the timeout, so a button that changes nothing is not silent', async () => {
        const activate = await prompt()
        registration.waiting!.postMessage.mockImplementation(() => { })

        activate()
        await vi.advanceTimersByTimeAsync(20000)
        expect(failures).toEqual(['activate-timeout'])
    })

    it('reports a worker that never finishes precaching', async () => {
        registration.waiting = null
        const installing = worker('installing')
        registration.installing = installing
        const activate = await promptFromInstalling(installing)

        activate()
        await vi.advanceTimersByTimeAsync(20000)
        expect(failures).toEqual(['install-timeout'])
        expect(installing.postMessage).not.toHaveBeenCalled()
    })

    it('waits for a worker that is still precaching before telling it to take over', async () => {
        registration.waiting = null
        const installing = worker('installing')
        registration.installing = installing

        const activate = await promptFromInstalling(installing)

        activate()
        await vi.advanceTimersByTimeAsync(1000)
        expect(installing.postMessage).not.toHaveBeenCalled()

        installing.advance('installed')
        await vi.waitFor(() => {
            if (installing.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })
    })

    it('reloads when there is no registration left to talk to', async () => {
        const activate = await prompt()
        ;(navigator.serviceWorker.getRegistration as ReturnType<typeof vi.fn>).mockResolvedValue(undefined)

        activate()
        await vi.waitFor(() => {
            if (reload.mock.calls.length === 0) throw new Error('not reloaded yet')
        })
        expect(reload).toHaveBeenCalled()
    })
})
