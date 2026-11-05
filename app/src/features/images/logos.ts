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
  // O R2 não envia Vary: Origin, então a cópia do <img> do avatar no cache HTTP não tem o header
  // CORS e a leitura falhava: relatórios offline saíam com o logo embutido.
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to fetch logo ${imageId} (${res.status})`);
  return res.blob();
}

// Aquecimento e geração pedem o mesmo logo ao mesmo tempo; uma requisição atende os dois.
const inFlight = new Map<string, Promise<string>>();

/**
 * Cache primeiro, depois a rede: offline, um logo aquecido online ainda chega ao relatório.
 * Lança erro quando nenhum dos dois o tem, para quem chama escolher o próprio fallback.
 */
export function getLogoDataUrl(imageId: string, sessionBrandId: string): Promise<string> {
  const key = `${sessionBrandId}:${imageId}`;
  const pending = inFlight.get(key);
  if (pending) return pending;

  const request = (async () => {
    try {
      const cached = await getCachedLogo(imageId, sessionBrandId);
      if (cached) return await blobToDataUrl(cached);
    } catch (err) {
      // Dados de site bloqueados rejeitam openDB; a rota pela rede ainda atende o relatório.
      console.warn("[logos] Could not read the logo cache", err);
    }

    const startedAt = getLogoEpoch();
    const blob = await fetchLogoBlob(imageId);
    try {
      await saveLogo(imageId, blob, sessionBrandId, startedAt);
    } catch (err) {
      // Só custa a cópia offline; este relatório já tem seus bytes.
      console.warn("[logos] Could not cache the logo", err);
    }
    return blobToDataUrl(blob);
  })().finally(() => inFlight.delete(key));

  inFlight.set(key, request);
  return request;
}
