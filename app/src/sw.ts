/// <reference lib="webworker" />
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { ExpirationPlugin } from 'workbox-expiration'
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import type { PrecacheEntry } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | PrecacheEntry)[] }

const IMAGE_CACHE = 'images-v2'
// Renamed once, and cleanupOutdatedCaches() only prunes workbox's own precaches:
// the old bucket outlived every sign-out with its private images still in it.
const RETIRED_IMAGE_CACHES = ['images']

const API_CACHE = 'api-cache'

const clearImageCaches = () =>
    Promise.all([IMAGE_CACHE, ...RETIRED_IMAGE_CACHES].map((name) => caches.delete(name)))

// The reason this worker is hand-written rather than generated: a worker Android
// has stopped only restarts for `message` if the listener is attached at top level.
self.addEventListener('message', (event) => {
    const data = event.data as { type?: string } | null
    if (data?.type === 'SKIP_WAITING') void self.skipWaiting()
    // Private images stay readable from cache long after the session that was
    // allowed to see them, so sign-out has to evict them. waitUntil: a worker
    // Android stops once the handler returns would drop the delete half way.
    if (data?.type === 'CLEAR_IMAGE_CACHE') event.waitUntil(clearImageCaches())
    // Keyed by URL alone: the next brand on this device would be served the last
    // one's /standards whenever the network is slow or down.
    if (data?.type === 'CLEAR_API_CACHE') event.waitUntil(caches.delete(API_CACHE))
})

self.addEventListener('activate', (event) => {
    event.waitUntil(Promise.all(RETIRED_IMAGE_CACHES.map((name) => caches.delete(name))))
})

// Deliberately no skipWaiting()/clientsClaim() at install: taking over mid-session
// swaps the precache under a page whose lazy chunks resolve to the old hashes.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

registerRoute(new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api/] }))

// With no base the app talks to its own origin through the dev proxy, so the
// path prefix is the only thing left to match on.
const apiBase = import.meta.env.VITE_API_BASE as string | undefined
const apiPattern = apiBase
    ? new RegExp(`^${new URL(apiBase).origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`)
    : /^https?:\/\/[^/]+\/api\//

registerRoute(
    // EventSource stays unrouted: its endless stream is a fetch event that never ends,
    // and skipWaiting cannot activate a new worker while the old one has one pending.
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
                // Every presign changes the signature, so keying on the full URL never
                // once hit and only piled up duplicates of one object.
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
