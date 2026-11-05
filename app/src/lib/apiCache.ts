// Isolado pelo mesmo motivo de imageCache.ts: o auth o chama em todo fim de sessão.

// Tem de bater com o nome do cache em sw.ts, que uma página não pode importar.
const API_CACHE = "api-cache";

export function clearApiCache(): void {
  // A página também limpa: após o fallback de unregister do pwa.ts, a página recarregada
  // não tem controller, mas as entradas da sessão antiga continuam no cache.
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_API_CACHE" });
  if ("caches" in window) {
    caches.delete(API_CACHE).catch((err: unknown) => {
      console.warn("[apiCache] Could not clear the API cache:", err);
    });
  }
}
