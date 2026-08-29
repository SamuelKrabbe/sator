// Standalone on purpose: the auth provider has to clear image caches on sign-out,
// and importing the images feature there would close an auth → images → auth cycle
// (the images API calls fetchWithRefresh).

export const IMAGE_URL_STORAGE_KEY = "sator-image-urls";

let clearMemoryCache: (() => void) | null = null;

// Registered by the images hook module so its in-memory map is wiped too. A
// sign-out that never touched an image leaves this null, which is nothing to do.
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

  // The worker holds the decoded bytes; the URLs above only point at them.
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_IMAGE_CACHE" });
}
