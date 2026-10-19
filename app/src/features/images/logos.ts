import { getImageURL } from "./api";
import { getCachedLogo, getLogoEpoch, saveLogo } from "./storage/logoCache";

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function fetchLogoBlob(imageId: string): Promise<Blob> {
  const { url } = await getImageURL(imageId);
  // R2 sends no Vary: Origin, so the avatar's <img> copy in the HTTP cache lacks the CORS
  // header and a cached read failed: offline reports carried the bundled logo instead.
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to fetch logo ${imageId} (${res.status})`);
  return res.blob();
}

// Warm-up and generation ask for the same logo at once; one request serves both.
const inFlight = new Map<string, Promise<string>>();

// Cache first, then the network: offline, a logo warmed while online still reaches
// the report. Throws when neither has it, so the caller picks its own fallback.
export function getLogoDataUrl(imageId: string, sessionBrandId: string): Promise<string> {
  const key = `${sessionBrandId}:${imageId}`;
  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = (async () => {
    try {
      const cached = await getCachedLogo(imageId, sessionBrandId);
      if (cached) return await blobToDataUrl(cached);
    } catch (err) {
      // Blocked site data rejects openDB; the network route can still serve the report.
      console.warn("[logos] Could not read the logo cache", err);
    }

    const startedAt = getLogoEpoch();
    const blob = await fetchLogoBlob(imageId);
    try {
      await saveLogo(imageId, blob, sessionBrandId, startedAt);
    } catch (err) {
      // Costs only the offline copy; this report still has its bytes.
      console.warn("[logos] Could not cache the logo", err);
    }
    return blobToDataUrl(blob);
  })().finally(() => inFlight.delete(key));

  inFlight.set(key, request);
  return request;
}
