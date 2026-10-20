// Standalone for the same reason as imageCache.ts: auth calls it on every session end.

// Must match the cache name in sw.ts, which a page cannot import.
const API_CACHE = "api-cache";

export function clearApiCache(): void {
  // The page clears too: after pwa.ts's unregister fallback a reloaded page has no
  // controller, yet the old session's entries are still cached.
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_API_CACHE" });
  if ("caches" in window) {
    caches.delete(API_CACHE).catch((err: unknown) => {
      console.warn("[apiCache] Could not clear the API cache:", err);
    });
  }
}
