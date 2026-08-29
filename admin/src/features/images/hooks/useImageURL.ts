import { useEffect, useReducer, useState } from "react";
import { getImageURL, getImageURLs } from "@/features/images/api";
import { IMAGE_URL_STORAGE_KEY, onClearImageCache } from "@/lib/imageCache";

interface CacheEntry {
  url: string;
  expiresAt: number;
}

// Presigned URLs outlive a page load (see IMAGE_PRESIGN_EXPIRY); refetch a bit
// early so a render never hands out a URL that expires mid-request.
const SAFETY_MARGIN_MS = 30_000;

const inFlight = new Map<string, Promise<CacheEntry>>();
// Ids currently part of an in-flight *batch* request, so a burst of re-renders
// (e.g. React re-running effects) doesn't fire the same batch call twice.
const batchPending = new Set<string>();
// Ids a request has already settled for, successfully or not. An image that is
// deleted or invisible is simply absent from the response, and without this a
// consumer could not tell that apart from one still in flight.
const attempted = new Set<string>();

function isFresh(entry: CacheEntry | undefined): entry is CacheEntry {
  return !!entry && entry.expiresAt - SAFETY_MARGIN_MS > Date.now();
}

// Survives a reload, which is the whole point: without it every page load pays a
// round trip per image before the browser can even start fetching the bytes.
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
    // A denied or full storage costs speed, never correctness — the in-memory
    // cache still serves this session.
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

// Resolves many ids in a single request instead of one per id — used by list
// views so rendering N rows costs one round trip rather than N.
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
    if (!imageId) return; // nothing to sync against an external system

    let isMounted = true;

    const run = async () => {
      // A fresh cache hit resolves without a network call, so announcing a load
      // would only flash a placeholder over an image already in hand.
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
  // Distinguishes "still in flight" from "there is no image", so a consumer can
  // hold a skeleton for the first and paint a fallback for the second.
  isResolving: (imageId: string | null | undefined) => boolean;
}

// Batched list counterpart: unresolved ids are simply absent from the map.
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- idsKey is the stable identity for `ids`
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

// Presigned URLs and the bytes behind them outlive the session that was allowed
// to see them, so sign-out drops both.
onClearImageCache(() => {
  cache.clear();
  attempted.clear();
});
