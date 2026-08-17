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
    addEventListener: ReturnType<typeof vi.fn>
    update: ReturnType<typeof vi.fn>
}
let reload: ReturnType<typeof vi.fn>

beforeEach(() => {
    vi.useFakeTimers()
    reload = vi.fn()
    Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...window.location, reload },
    })

    registration = {
        waiting: worker(),
        installing: null,
        addEventListener: vi.fn(),
        update: vi.fn().mockResolvedValue(undefined),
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

    it('keeps the prompt up instead of faking a refresh when the worker never activates', async () => {
        const activate = await prompt()
        // A worker that ignores SKIP_WAITING: reloading here would come back on
        // the old precache and offer the same update again, forever.
        registration.waiting!.postMessage.mockImplementation(() => { })

        activate()
        await vi.waitFor(() => {
            if (registration.waiting!.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })

        await vi.advanceTimersByTimeAsync(20000)
        expect(reload).not.toHaveBeenCalled()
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
