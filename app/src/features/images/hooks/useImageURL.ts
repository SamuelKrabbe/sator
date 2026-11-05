import { useEffect, useReducer, useState } from "react";
import { getImageURL, getImageURLs } from "@/features/images/api";
import { IMAGE_URL_STORAGE_KEY, onClearImageCache } from "@/lib/imageCache";

interface CacheEntry {
  url: string;
  expiresAt: number;
}

// URLs pré-assinadas duram mais que um carregamento de página (ver IMAGE_PRESIGN_EXPIRY);
// rebusca um pouco antes para um render nunca entregar uma URL que expira no meio da requisição.
const SAFETY_MARGIN_MS = 30_000;

const inFlight = new Map<string, Promise<CacheEntry>>();
// Ids que fazem parte de um *lote* em andamento, para uma rajada de re-renders
// (p. ex. React reexecutando efeitos) não disparar o mesmo lote duas vezes.
const batchPending = new Set<string>();
// Ids que uma requisição já resolveu, de um jeito ou de outro: imagem apagada ou invisível
// só falta na resposta, e sem isto parece ainda em andamento.
const attempted = new Set<string>();

function isFresh(entry: CacheEntry | undefined): entry is CacheEntry {
  return !!entry && entry.expiresAt - SAFETY_MARGIN_MS > Date.now();
}

// Sobrevive a um reload, que é o objetivo: sem isso cada carregamento paga uma ida e volta
// por imagem antes de o navegador sequer começar a buscar os bytes.
function readStoredCache(): Map<string, CacheEntry> {
  try {
    const raw = localStorage.getItem(IMAGE_URL_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return new Map();

    const entries = new Map<string, CacheEntry>();
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== "object" || value === null) continue;
      const { url, expiresAt } = value as Partial<CacheEntry>;
      if (typeof url !== "string" || typeof expiresAt !== "number") continue;
      if (isFresh({ url, expiresAt })) entries.set(id, { url, expiresAt });
    }
    return entries;
  } catch {
    return new Map();
  }
}

const cache = readStoredCache();

function persistCache(): void {
  try {
    localStorage.setItem(IMAGE_URL_STORAGE_KEY, JSON.stringify(Object.fromEntries(cache)));
  } catch (err) {
    // Storage negado ou cheio custa velocidade, nunca correção — o cache em memória
    // ainda atende esta sessão.
    console.warn("[useImageURL] Could not persist image URLs", err);
  }
}

function remember(id: string, entry: CacheEntry): void {
  cache.set(id, entry);
  persistCache();
}

async function resolve(imageId: string): Promise<CacheEntry> {
  const cached = cache.get(imageId);
  if (isFresh(cached)) return cached;

  let pending = inFlight.get(imageId);
  if (!pending) {
    pending = getImageURL(imageId)
      .then((res) => {
        const entry: CacheEntry = { url: res.url, expiresAt: new Date(res.expires_at).getTime() };
        remember(imageId, entry);
        return entry;
      })
      .finally(() => {
        inFlight.delete(imageId);
        attempted.add(imageId);
      });
    inFlight.set(imageId, pending);
  }
  return pending;
}

// Resolve muitos ids numa só requisição: uma lista de N linhas paga uma ida e volta, não N.
async function resolveBatch(imageIds: string[]): Promise<void> {
  const toFetch = imageIds.filter((id) => !isFresh(cache.get(id)) && !batchPending.has(id));
  if (toFetch.length === 0) return;

  toFetch.forEach((id) => batchPending.add(id));
  try {
    const results = await getImageURLs(toFetch);
    for (const id of toFetch) {
      const entry = results[id];
      if (entry) {
        cache.set(id, { url: entry.url, expiresAt: new Date(entry.expires_at).getTime() });
      }
    }
    persistCache();
  } finally {
    toFetch.forEach((id) => {
      batchPending.delete(id);
      attempted.add(id);
    });
  }
}

export function useImageURL(imageId: string | null | undefined): { url: string | null; isLoading: boolean } {
  const cached = imageId ? cache.get(imageId) : undefined;
  const [url, setUrl] = useState<string | null>(isFresh(cached) ? cached.url : null);
  const [isLoading, setIsLoading] = useState<boolean>(!!imageId && !isFresh(cached));

  useEffect(() => {
    if (!imageId) return;

    let isMounted = true;

    const run = async () => {
      // Um acerto de cache válido resolve sem rede, então anunciar carregamento só
      // piscaria um placeholder sobre uma imagem já disponível.
      if (!isFresh(cache.get(imageId))) setIsLoading(true);
      try {
        const entry = await resolve(imageId);
        if (isMounted) setUrl(entry.url);
      } catch (err) {
        console.error("[useImageURL] Failed to resolve image URL", err);
        if (isMounted) setUrl(null);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void run();
    return () => { isMounted = false; };
  }, [imageId]);

  if (!imageId) {
    return { url: null, isLoading: false };
  }

  return { url, isLoading };
}

export interface ImageURLBatch {
  urls: Record<string, string>;
  /**
   * Distingue "ainda em andamento" de "não há imagem", para quem consome manter um
   * skeleton no primeiro caso e pintar um fallback no segundo.
   */
  isResolving: (imageId: string | null | undefined) => boolean;
}

/** Contraparte em lote para listas: ids não resolvidos simplesmente faltam no mapa. */
export function useImageURLs(imageIds: (string | null | undefined)[]): ImageURLBatch {
  const ids = Array.from(new Set(imageIds.filter((id): id is string => !!id))).sort();
  const idsKey = ids.join(",");
  const [, forceRerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (ids.length === 0) return;

    let isMounted = true;

    void resolveBatch(ids)
      .catch((err) => console.error("[useImageURLs] Failed to resolve batch", err))
      .finally(() => { if (isMounted) forceRerender(); });

    return () => { isMounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- idsKey é a identidade estável de `ids`
  }, [idsKey]);

  const resolved: Record<string, string> = {};
  for (const id of ids) {
    const cached = cache.get(id);
    if (isFresh(cached)) resolved[id] = cached.url;
  }

  const isResolving = (imageId: string | null | undefined) =>
    !!imageId && !resolved[imageId] && !attempted.has(imageId);

  return { urls: resolved, isResolving };
}

// URLs pré-assinadas e os bytes por trás delas sobrevivem à sessão que podia vê-las,
// então o logout descarta os dois.
onClearImageCache(() => {
  cache.clear();
  attempted.clear();
});
