// Isolado pelo mesmo motivo de imageCache.ts: auth o chama a cada fim de sessão.

// Tem de bater com o nome do cache em sw.ts, que uma página não pode importar.
const API_CACHE = "api-cache";

export function clearApiCache(): void {
  // A página também limpa: após o fallback de unregister do pwa.ts uma página recarregada não tem
  // controller, e as entradas da sessão anterior seguem no cache.
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_API_CACHE" });
  if ("caches" in window) {
    caches.delete(API_CACHE).catch((err: unknown) => {
      console.warn("[apiCache] Could not clear the API cache:", err);
    });
  }
}
