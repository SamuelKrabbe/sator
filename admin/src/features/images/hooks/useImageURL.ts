import { useEffect, useReducer, useState } from "react";
import { getImageURL, getImageURLs } from "@/features/images/api";

interface CacheEntry {
  url: string;
  expiresAt: number;
}

// Presigned URLs are valid for 15min server-side (see api/internal/image/handler.go);
// refetch a bit early so a render never hands out a URL that expires mid-request.
const SAFETY_MARGIN_MS = 30_000;

const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<CacheEntry>>();
// Ids currently part of an in-flight *batch* request, so a burst of re-renders
// (e.g. React re-running effects) doesn't fire the same batch call twice.
const batchPending = new Set<string>();

function isFresh(entry: CacheEntry | undefined): entry is CacheEntry {
  return !!entry && entry.expiresAt - SAFETY_MARGIN_MS > Date.now();
}

async function resolve(imageId: string): Promise<CacheEntry> {
  const cached = cache.get(imageId);
  if (isFresh(cached)) return cached;

  let pending = inFlight.get(imageId);
  if (!pending) {
    pending = getImageURL(imageId)
      .then((res) => {
        const entry: CacheEntry = { url: res.url, expiresAt: new Date(res.expires_at).getTime() };
        cache.set(imageId, entry);
        return entry;
      })
      .finally(() => inFlight.delete(imageId));
    inFlight.set(imageId, pending);
  }
  return pending;
}

// Resolves many ids in a single request instead of one per id — used by list
// views (a grid of partner logos, a list of brand logos) so rendering N rows
// costs one round trip rather than N.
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
  } finally {
    toFetch.forEach((id) => batchPending.delete(id));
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
      setIsLoading(true);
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

// List-view counterpart to useImageURL: resolves every id in one batched
// request and returns whatever's currently cached, keyed by id. Ids that
// haven't resolved yet (or have no image) are simply absent from the map.
export function useImageURLs(imageIds: (string | null | undefined)[]): Record<string, string> {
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
  return resolved;
}
