// Isolado: auth limpa os caches de imagem ao sair, e importar a feature de imagens ali fecharia
// um ciclo auth → images → auth via fetchWithRefresh.

export const IMAGE_URL_STORAGE_KEY = "sator-image-urls";

let clearMemoryCache: (() => void) | null = null;

/** Registrado pelo módulo do hook de imagens para o mapa em memória ser limpo também. Uma saída
    que nunca tocou imagem deixa isto null, e não há nada a fazer. */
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
