import { useState, useEffect, useCallback } from "react";
import { useEvents } from "@/features/events";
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
  const [standards, setStandards] = useState<StandardWithPms[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();

  // PURE BACKGROUND SYNC: Fetches standards and dumps to IndexedDB
  const syncStandardsToIndexedDB = useCallback(async () => {
    try {
      const data = await getStandards();
      await deleteAllStandards();
      if (data.length > 0) {
        await saveStandards(data);
      }
    } catch (err) {
      console.error("[useStandards] Background sync failed:", err);
    }
  }, []);

  // BOOTSTRAP STANDARDS FROM CACHE
  const loadStandardsFromCache = useCallback(async () => {
    try {
      const cached = await getAllStandards();
      if (cached.length > 0) {
        setStandards(cached);
      } else {
        const data = await getStandards();
        const result = data ?? [];
        setStandards(result);
        if (result.length > 0) {
          await deleteAllStandards();
          await saveStandards(result);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, []);

  // EAGER BOOTSTRAP: Load cache immediately -> silent background sync of EVERYTHING
  useEffect(() => {
    let isMounted = true;

    const bootstrap = async () => {
      await loadStandardsFromCache();
      await syncStandardsToIndexedDB();

      if (isMounted) {
        const updatedStandards = await getAllStandards();
        setStandards(updatedStandards);
      }
    };

    void bootstrap();
    return () => { isMounted = false; };
  }, [loadStandardsFromCache, syncStandardsToIndexedDB]);

  // SSE LISTENER: Re-syncs standards silently when the backend broadcasts a change
  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "brand_standards") {
      const handleSSE = async () => {
        await syncStandardsToIndexedDB();

        const updatedStandards = await getAllStandards();
        setStandards(updatedStandards);
      };
      void handleSSE();
    }
  }, [lastEvent, syncStandardsToIndexedDB]);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    await syncStandardsToIndexedDB();
    await loadStandardsFromCache();
  }, [syncStandardsToIndexedDB, loadStandardsFromCache]);

  return { standards, isLoading, error, refetch };
}
