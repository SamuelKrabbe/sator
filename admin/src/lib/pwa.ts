const SW_URL = '/sw.js'
// Um aparelho de campo pode passar o dia numa aba aberta; sem poll, a única checagem
// de atualização é uma navegação a frio.
const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
// Generoso de propósito: um celular em dados móveis pode ainda estar no precache, e
// recarregar cedo só serve o build antigo de novo.
const INSTALL_TIMEOUT_MS = 15000
// Um worker vivo ativa em bem menos de um segundo; um congelado nunca responde, medido
// em aparelho real com uma mensagem e com quatro.
const ACTIVATION_TIMEOUT_MS = 4000
// Uma tentativa por sessão, senão um worker que não ativa custa um reload por launch.
// Limpa quando um startup não acha nada em espera, senão um documento de dias fica travado.
const UPDATE_RELOAD_KEY = 'pwa-update-reload'
// O Android retoma um PWA congelado no mesmo documento, então o startup pode estar a dias.
// Voltar após esse tempo é a próxima visita, não uma ida ao WhatsApp no meio da demo.
const RESUME_APPLY_AFTER_MS = 30 * 60 * 1000

function markUpdateReload(): void {
    try {
        sessionStorage.setItem(UPDATE_RELOAD_KEY, '1')
    } catch (error) {
        // O storage pode ser recusado; o custo é um reload a mais.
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
        // Storage ilegível já foi reportado pela leitura acima.
    }
}

// Último recurso quando o worker em espera não assume, como limpar dados do site à mão:
// a próxima carga refaz o precache, custando um download, não o suporte offline.
async function discardAndReload(reload: () => void): Promise<void> {
    try {
        const registration = await navigator.serviceWorker.getRegistration('/')
        await registration?.unregister()
    } catch (error) {
        console.error('Could not drop the stuck service worker', error)
    }
    reload()
}

/** Resolve quando o worker chega a `state`, ou na hora se já passou dele. */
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

// Só recarrega quando o worker reporta `activated`: um reload por tempo voltava no
// precache antigo e oferecia a mesma atualização para sempre.
async function applyWaitingWorker(worker: ServiceWorker, reload: () => void): Promise<void> {
    try {
        // Um worker ainda no precache não pode pular a espera.
        const installed = await Promise.race([reaches(worker, 'installed'), after(INSTALL_TIMEOUT_MS)])
        if (installed === 'timeout') {
            console.error('Service worker did not finish installing; staying on this build')
            return
        }

        worker.postMessage({ type: 'SKIP_WAITING' })

        const activated = await Promise.race([reaches(worker, 'activated'), after(ACTIVATION_TIMEOUT_MS)])
        if (activated === 'timeout') {
            // Medido em Android real: um worker congelado pelo SO não recebe nada, então é por
            // aqui que um app congelado de fato se atualiza.
            console.error('Service worker ignored SKIP_WAITING; dropping it and reloading')
            await discardAndReload(reload)
            return
        }

        // Normalmente o controllerchange chega antes; isto cobre a página que nunca teve
        // controller.
        reload()
    } catch (error) {
        console.error('Service worker activation failed', error)
        reload()
    }
}

// A atualização no startup apaga o precache antigo sob um documento ainda no build antigo,
// e o host responde a um chunk ausente com index.html. O próximo import lazy não carrega.
const CHUNK_RELOAD_KEY = 'pwa-chunk-reload'

export function reloadOnStaleChunk(): () => void {
    const onPreloadError = () => {
        try {
            // Uma segunda falha após o reload não é build velho; o error boundary a mostra.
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

// Aplicado no startup ou ao voltar de longa ausência, nunca no meio da visita nem por prompt:
// usuários vendem com o app aberto. app/README.md, "Atualizações do service worker".
export function registerServiceWorker(): () => void {
    if (!('serviceWorker' in navigator)) return () => { }
    // O dev server não serve /sw.js, então registrar ali só loga um 404.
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
                    // Nada pendente: este documento está atual, então o próximo pode gastar um reload de
                    // novo.
                    clearUpdateReload()
                    return
                }
                // O reload que isto faria já aconteceu nesta sessão: um worker que não ativa não pode
                // custar um toda vez.
                if (!alreadyReloadedThisSession()) void applyWaitingWorker(waiting, reloadOnce)
            }

            apply()

            // Baixa o próximo build em segundo plano. Nada aqui assume um documento que está na
            // tela.
            intervalId = window.setInterval(() => void registration.update(), UPDATE_CHECK_INTERVAL_MS)

            let hiddenSince: number | null = null
            onVisibilityChange = () => {
                if (document.visibilityState === 'hidden') {
                    hiddenSince = Date.now()
                    return
                }
                // Voltar após longa ausência é a próxima visita, então aplica como um startup.
                const away = hiddenSince === null ? 0 : Date.now() - hiddenSince
                hiddenSince = null
                void registration
                    .update()
                    // Offline a checagem falha, e o worker já baixado continua sendo o
                    // que será aplicado.
                    .catch((error: unknown) => console.warn('Update check failed', error))
                    .then(() => {
                        if (away >= RESUME_APPLY_AFTER_MS) apply()
                    })
            }
            document.addEventListener('visibilitychange', onVisibilityChange)
        })
        .catch((error: unknown) => {
            // Um registro que falha só custa o suporte offline, então não pode derrubar o app,
            // mas também não pode ficar em silêncio.
            console.error('Service worker registration failed', error)
        })

    return () => {
        disposed = true
        navigator.serviceWorker.removeEventListener('controllerchange', reloadOnce)
        if (intervalId !== undefined) window.clearInterval(intervalId)
        if (onVisibilityChange) document.removeEventListener('visibilitychange', onVisibilityChange)
    }
}
