import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { registerServiceWorker, reloadOnStaleChunk } from './pwa'

// Cobre o que quebrou num celular real: um build baixado mas nunca assumido, e um
// worker congelado pelo SO que não responde nada.

interface FakeWorker {
    state: string
    postMessage: ReturnType<typeof vi.fn>
    addEventListener: ReturnType<typeof vi.fn>
    removeEventListener: ReturnType<typeof vi.fn>
    /** Leva o worker pelo ciclo de vida como o navegador faria. */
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
    // O worker real ativa quando mandado pular a espera.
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

function register(): () => void {
    vi.stubEnv('DEV', false)
    return registerServiceWorker()
}

function setVisibility(state: 'visible' | 'hidden'): void {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
    document.dispatchEvent(new Event('visibilitychange'))
}

describe('registerServiceWorker', () => {
    it('takes over a build that is already waiting when the app starts', async () => {
        const waiting = registration.waiting!
        register()

        await vi.waitFor(() => {
            if (reload.mock.calls.length === 0) throw new Error('not reloaded yet')
        })
        expect(waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    })

    it('leaves a build that arrives while the app is open for the next launch', async () => {
        // Um vendedor está mostrando esta tela a um produtor: nada recarrega por baixo dele.
        registration.waiting = null
        register()
        await vi.advanceTimersByTimeAsync(100)

        registration.waiting = worker()
        await vi.advanceTimersByTimeAsync(10000)

        expect(registration.waiting.postMessage).not.toHaveBeenCalled()
        expect(reload).not.toHaveBeenCalled()
    })

    it('drops a worker that ignores SKIP_WAITING and reloads without it', async () => {
        // Medido em aparelho real: um worker congelado pelo Android não recebe nada, então
        // é por aqui que um app congelado se atualiza.
        const waiting = registration.waiting!
        waiting.postMessage.mockImplementation(() => { })
        register()

        await vi.waitFor(() => {
            if (waiting.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })
        await vi.advanceTimersByTimeAsync(6000)

        expect(registration.unregister).toHaveBeenCalled()
        expect(reload).toHaveBeenCalled()
    })

    it('gives up on an unanswered worker in seconds, not in fifteen', async () => {
        const waiting = registration.waiting!
        waiting.postMessage.mockImplementation(() => { })
        register()

        await vi.advanceTimersByTimeAsync(5000)
        expect(registration.unregister).toHaveBeenCalled()
    })

    it('waits for a worker that is still precaching before telling it to take over', async () => {
        const installing = worker('installing')
        registration.waiting = installing
        register()

        await vi.advanceTimersByTimeAsync(1000)
        expect(installing.postMessage).not.toHaveBeenCalled()

        installing.advance('installed')
        await vi.waitFor(() => {
            if (installing.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })
    })

    it('stays put when a worker never finishes precaching', async () => {
        const installing = worker('installing')
        registration.waiting = installing
        register()

        await vi.advanceTimersByTimeAsync(20000)
        expect(installing.postMessage).not.toHaveBeenCalled()
        expect(reload).not.toHaveBeenCalled()
        expect(registration.unregister).not.toHaveBeenCalled()
    })

    it('reloads at most once per session, however stuck the worker is', async () => {
        // Sem isto, um worker que não ativa custa um reload, e um re-precache completo, a
        // cada launch da mesma sessão.
        sessionStorage.setItem('pwa-update-reload', '1')
        const waiting = registration.waiting!
        register()

        await vi.advanceTimersByTimeAsync(20000)
        expect(waiting.postMessage).not.toHaveBeenCalled()
        expect(reload).not.toHaveBeenCalled()
    })

    it('clears the session cap once a startup finds nothing waiting', async () => {
        // O Android mantém um documento PWA vivo por dias, então um limite nunca limpo impede
        // essa instalação de se atualizar de novo.
        sessionStorage.setItem('pwa-update-reload', '1')
        registration.waiting = null
        register()

        await vi.advanceTimersByTimeAsync(100)
        expect(sessionStorage.getItem('pwa-update-reload')).toBeNull()
    })

    it('applies a waiting build when the app comes back after a long absence', async () => {
        // Retomar um PWA congelado reaproveita o documento, então o "no início" nunca voltaria
        // num celular que só vai para segundo plano.
        registration.waiting = null
        register()
        await vi.advanceTimersByTimeAsync(100)

        setVisibility('hidden')
        await vi.advanceTimersByTimeAsync(31 * 60 * 1000)

        const waiting = worker()
        registration.waiting = waiting
        setVisibility('visible')

        await vi.waitFor(() => {
            if (waiting.postMessage.mock.calls.length === 0) throw new Error('not posted yet')
        })
        expect(reload).toHaveBeenCalled()
    })

    it('leaves the build alone on a quick switch away and back', async () => {
        // Olhar o WhatsApp no meio da visita não pode recarregar a tela sendo mostrada.
        registration.waiting = null
        register()
        await vi.advanceTimersByTimeAsync(100)

        setVisibility('hidden')
        await vi.advanceTimersByTimeAsync(60 * 1000)

        const waiting = worker()
        registration.waiting = waiting
        setVisibility('visible')

        await vi.advanceTimersByTimeAsync(10000)
        expect(waiting.postMessage).not.toHaveBeenCalled()
        expect(reload).not.toHaveBeenCalled()
    })

    it('registers nothing in dev, where there is no worker to talk to', async () => {
        vi.stubEnv('DEV', true)
        registerServiceWorker()

        await vi.advanceTimersByTimeAsync(1000)
        expect(navigator.serviceWorker.register).not.toHaveBeenCalled()
    })
})

describe('reloadOnStaleChunk', () => {
    function failChunk(): Event {
        const event = new Event('vite:preloadError', { cancelable: true })
        window.dispatchEvent(event)
        return event
    }

    it('reloads onto the current build when a chunk of the replaced one fails to load', () => {
        const dispose = reloadOnStaleChunk()
        failChunk()
        dispose()

        expect(reload).toHaveBeenCalledTimes(1)
    })

    it('reloads only once a session, so a chunk that keeps failing cannot loop', () => {
        const dispose = reloadOnStaleChunk()
        failChunk()
        failChunk()
        dispose()

        expect(reload).toHaveBeenCalledTimes(1)
    })
})
