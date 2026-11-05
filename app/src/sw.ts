/// <reference lib="webworker" />
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { ExpirationPlugin } from 'workbox-expiration'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import type { PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] }

const IMAGE_CACHE = 'images-v2'
// Renomeado uma vez, e cleanupOutdatedCaches() só poda os precaches do workbox: o
// bucket antigo sobrevivia a todo sign-out com as imagens privadas dentro.
const RETIRED_IMAGE_CACHES = ['images']

const API_CACHE = 'api-cache'

const clearImageCaches = () =>
    Promise.all([IMAGE_CACHE, ...RETIRED_IMAGE_CACHES].map((name) => caches.delete(name)))

// O motivo de este worker ser escrito à mão: um worker que o Android parou só reinicia
// para `message` se o listener estiver no nível de topo.
self.addEventListener('message', (event) => {
    const data = event.data as { type?: string } | null
    if (data?.type === 'SKIP_WAITING') void self.skipWaiting()
    // Imagens privadas continuam legíveis do cache muito depois da sessão autorizada, então
    // o sign-out as remove. waitUntil: um worker parado ao fim do handler cortaria a exclusão.
    if (data?.type === 'CLEAR_IMAGE_CACHE') event.waitUntil(clearImageCaches())
    // Indexado só pela URL: a próxima marca neste aparelho receberia o /standards da última
    // sempre que a rede estivesse lenta ou fora.
    if (data?.type === 'CLEAR_API_CACHE') event.waitUntil(caches.delete(API_CACHE))
})

self.addEventListener('activate', (event) => {
    event.waitUntil(Promise.all(RETIRED_IMAGE_CACHES.map((name) => caches.delete(name))))
})

// Sem skipWaiting()/clientsClaim() na instalação, de propósito: assumir no meio da sessão
// troca o precache sob uma página cujos chunks lazy apontam para os hashes antigos.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api/] }))

// Sem base, o app fala com a própria origem pelo proxy de dev, então só resta casar o
// prefixo do path.
const apiBase = import.meta.env.VITE_API_BASE as string | undefined
const apiPattern = apiBase
    ? new RegExp(`^${new URL(apiBase).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`)
    : /^https?:\/\/[^/]+\/api\//

registerRoute(
    // O EventSource fica sem rota: seu stream infinito é um fetch event que nunca termina, e
    // o skipWaiting não ativa um worker novo enquanto o antigo tem um pendente.
    ({ url, request }) => apiPattern.test(url.href) && request.headers.get('Accept') !== 'text/event-stream',
    new NetworkFirst({
        cacheName: API_CACHE,
        networkTimeoutSeconds: 5,
        plugins: [
            new CacheableResponsePlugin({ statuses: [0, 200] }),
            new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 }),
        ],
    }),
    'GET',
)

registerRoute(
    ({ request }) => request.destination === 'font',
    new CacheFirst({
        cacheName: 'fonts',
        plugins: [new ExpirationPlugin({ maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 })],
    }),
    'GET',
)

registerRoute(
    ({ request }) => request.destination === 'image',
    new CacheFirst({
        cacheName: IMAGE_CACHE,
        plugins: [
            {
                // Todo presign muda a assinatura, então indexar pela URL inteira nunca acertava e só
                // empilhava cópias do mesmo objeto.
                cacheKeyWillBeUsed: async ({ request }) => {
                    const url = new URL(request.url)
                    return `${url.origin}${url.pathname}`
                },
            },
            new ExpirationPlugin({ maxEntries: 60, maxAgeSeconds: 60 * 60 * 24 * 30 }),
        ],
    }),
    'GET',
)

registerRoute(
    ({ request }) => request.destination === 'script' || request.destination === 'style',
    new StaleWhileRevalidate({
        cacheName: 'static-resources',
        plugins: [new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 30 })],
    }),
    'GET',
)
