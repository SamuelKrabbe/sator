// Standalone for the same reason as imageCache.ts: auth calls it on every session end.

export function clearApiCache(): void {
  // No controller means no worker has cached anything for this page.
  navigator.serviceWorker?.controller?.postMessage({ type: "CLEAR_API_CACHE" });
}
