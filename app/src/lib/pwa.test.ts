import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerServiceWorker } from './pwa'

/**
 * The update button posts to whichever worker is waiting *now*. These tests
 * cover the case that broke on a real Android phone: the worker captured when
 * the prompt was raised is gone by the time the button is pressed.
 */

interface FakeWorker {
    state: string
    postMessage: ReturnType<typeof vi.fn>
    addEventListener: ReturnType<typeof vi.fn>
}

function worker(state = 'installed'): FakeWorker {
    return { state, postMessage: vi.fn(), addEventListener: vi.fn() }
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

async function prompt(): Promise<() => void> {
    vi.stubEnv('DEV', false)
    let activate: (() => void) | null = null
    registerServiceWorker((fn) => { activate = fn })
    await vi.waitFor(() => {
        if (!activate) throw new Error('no update prompt yet')
    })
    return activate!
}

describe('registerServiceWorker', () => {
    it('offers the update when a build is waiting behind a live controller', async () => {
        await expect(prompt()).resolves.toBeTypeOf('function')
    })

    it('posts to the worker waiting at click time, not the one captured at prompt time', async () => {
        const activate = await prompt()

        // Android freezing a backgrounded PWA can leave the whole registration
        // captured at prompt time detached: posting through it reaches nothing.
        // A fresh lookup is the only way to find the worker that is really
        // waiting, so the stale object keeps a worker that must never be used.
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

    it('reloads anyway when the worker never takes over', async () => {
        const activate = await prompt()

        activate()
        await vi.waitFor(() => {
            if (registration.waiting!.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })
        expect(reload).not.toHaveBeenCalled()

        // Without this the button is a no-op from the user's point of view.
        await vi.advanceTimersByTimeAsync(3000)
        expect(reload).toHaveBeenCalled()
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
