// Isolado: o auth limpa caches de imagem no sign-out, e importar a feature images ali
// fecharia um ciclo auth → images → auth via fetchWithRefresh.

export const IMAGE_URL_STORAGE_KEY = "sator-image-urls";

let clearMemoryCache: (() => void) | null = null;

// Registrado pelo módulo de hooks de images para o mapa em memória ser zerado também.
// Um sign-out que nunca tocou imagem deixa isto null, e não há o que fazer.
export function onClearImageCache(clear: () => void): void {
  clearMemoryCache = clear;
}

export function clearImageCache(): void {
  clearMemoryCache?.();

  try {
    localStorage.removeItem(IMAGE_URL_STORAGE_KEY);
  } catch (err) {
    console.warn("[imageCache] Could not clear stored image URLs", err);
  }

  // O worker guarda os bytes decodificados; as URLs acima só apontam para eles.
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_IMAGE_CACHE" });
}
