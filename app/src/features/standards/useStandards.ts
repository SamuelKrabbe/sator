import { useState, useEffect, useCallback } from "react";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type StandardWithPms,
  getStandards,
  getAllStandards,
  saveStandards,
  deleteAllStandards,
} from "@/features/standards";

// Mirrors CultivarsProvider's cache-first-then-sync shape: render whatever is
// cached immediately, then silently reconcile with the network in the
// background so stale offline data self-heals as soon as connectivity (or a
// fresher SSE-triggered fetch) allows.
export function useStandards() {
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? "";
  const [standards, setStandards] = useState<StandardWithPms[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();

  // PURE BACKGROUND SYNC: Fetches standards and dumps to IndexedDB. Stamps
  // every row with the current session's brand id (getAllStandards rejects a
  // stamp mismatch as a cache miss) and — unlike a bare console.error — also
  // surfaces the failure via `error` so a caller can't mistake a failed sync
  // for a successful, merely-empty one.
  const syncStandardsToIndexedDB = useCallback(async () => {
    try {
      const data = await getStandards();
      await deleteAllStandards();
      if (data.length > 0) {
        await saveStandards(data, sessionBrandId);
      }
      setError(null);
    } catch (err) {
      console.error("[useStandards] Background sync failed:", err);
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [sessionBrandId]);

  // Reports whether it was served from IndexedDB. On a miss it has already
  // fetched fresh data, and the caller uses that to skip a background sync
  // that would hit the same endpoint a second time.
  const loadStandardsFromCache = useCallback(async (): Promise<boolean> => {
    try {
      const cached = await getAllStandards(sessionBrandId);
      if (cached.length > 0) {
        setStandards(cached);
        return true;
      }
      const data = await getStandards();
      const result = data ?? [];
      setStandards(result);
      if (result.length > 0) {
        await deleteAllStandards();
        await saveStandards(result, sessionBrandId);
      }
      return false;
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
      // Treat a failed load as a cache hit so the caller still syncs: that is
      // the path most likely to recover.
      return true;
    } finally {
      setIsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    // Mirrors CultivarsProvider: no brand means no session, so every call in
    // bootstrap would 401. The effect re-runs when the brand lands.
    if (!sessionBrandId) return;

    let isMounted = true;

    const bootstrap = async () => {
      const servedFromCache = await loadStandardsFromCache();
      if (servedFromCache) await syncStandardsToIndexedDB();

      if (isMounted) {
        const updatedStandards = await getAllStandards(sessionBrandId);
        setStandards(updatedStandards);
      }
    };

    void bootstrap();
    return () => { isMounted = false; };
  }, [loadStandardsFromCache, syncStandardsToIndexedDB, sessionBrandId]);

  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "brand_standards") {
      const handleSSE = async () => {
        await syncStandardsToIndexedDB();

        const updatedStandards = await getAllStandards(sessionBrandId);
        setStandards(updatedStandards);
      };
      void handleSSE();
    }
  }, [lastEvent, syncStandardsToIndexedDB, sessionBrandId]);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    await syncStandardsToIndexedDB();
    await loadStandardsFromCache();
  }, [syncStandardsToIndexedDB, loadStandardsFromCache]);

  return { standards, isLoading, error, refetch };
}
