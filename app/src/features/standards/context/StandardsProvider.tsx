import { useState, useEffect, useLayoutEffect, useCallback, useRef, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync, useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import { servedAt, stampSync } from "@/lib/syncStamps";
import { getStandards } from "../api";
import { getBrsStandards, getCachedBrsStandards } from "../brsApi";
import { getAllStandards, replaceAllStandards } from "../storage";
import type { StandardWithPms } from "../types";
import { StandardsContext } from "./StandardsContext";

// One bootstrap and one SSE listener for the whole app, and the BRS list is warm
// before a cultivar is ever selected.
export function StandardsProvider({ children }: { children: ReactNode }) {
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? "";
  // A licensed brand resolves to itself server-side, so its own standards are the
  // BRS standards — fetching them again is a round trip for identical rows.
  const canSellBrs = brand?.can_sell_brs === true;
  const { refreshAt } = useEvents();

  const [standards, setStandards] = useState<StandardWithPms[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);

  const [brsStandards, setBrsStandards] = useState<StandardWithPms[]>([]);
  const [brsStandardsLoading, setBrsStandardsLoading] = useState(false);
  const [brsStandardsError, setBrsStandardsError] = useState<Error | string | null>(null);

  // Reset while rendering, not in an effect: an effect would commit one frame of the
  // previous brand's standards under the new session.
  const [loadedBrandId, setLoadedBrandId] = useState(sessionBrandId);
  if (loadedBrandId !== sessionBrandId) {
    setLoadedBrandId(sessionBrandId);
    setStandards([]);
    setIsLoading(true);
    setError(null);
    setBrsStandards([]);
    setBrsStandardsError(null);
  }

  // A fetch can outlive its session and overwrite the next brand's rows, so every job
  // captures its brand and asks this after each await.
  const currentBrandRef = useRef(sessionBrandId);
  // Layout, not passive: a fetch resolving between commit and a passive effect would
  // still read the old brand.
  useLayoutEffect(() => {
    currentBrandRef.current = sessionBrandId;
  }, [sessionBrandId]);

  // Stamps every row with the session brand, and surfaces a failed sync through
  // error so a caller cannot read it as a successful empty one.
  const syncStandardsToIndexedDB = useCallback(async () => {
    try {
      let fetchedAt = Date.now();
      const data = await getStandards((res) => { fetchedAt = servedAt(res); });
      if (currentBrandRef.current !== sessionBrandId) return;
      await replaceAllStandards(data, sessionBrandId);
      if (currentBrandRef.current !== sessionBrandId) return;
      stampSync("standards", sessionBrandId, fetchedAt);
      setError(null);
    } catch (err) {
      console.error("[StandardsProvider] Background sync failed:", err);
      if (currentBrandRef.current !== sessionBrandId) return;
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [sessionBrandId]);

  // Reports a cache hit so the caller can skip a background sync that would hit the
  // same endpoint twice.
  const loadStandardsFromCache = useCallback(async (): Promise<boolean> => {
    try {
      const cached = await getAllStandards(sessionBrandId);
      if (currentBrandRef.current !== sessionBrandId) return true;
      if (cached.length > 0) {
        setStandards(cached);
        return true;
      }
      let fetchedAt = Date.now();
      const data = await getStandards((res) => { fetchedAt = servedAt(res); });
      if (currentBrandRef.current !== sessionBrandId) return true;
      const result = data ?? [];
      setStandards(result);
      if (result.length > 0) {
        await replaceAllStandards(result, sessionBrandId);
      }
      // Stamped even when the brand has no standards to cache.
      stampSync("standards", sessionBrandId, fetchedAt);
      return false;
    } catch (err) {
      if (currentBrandRef.current === sessionBrandId) {
        setError(err instanceof Error ? err : new Error(String(err)));
      }
      // Treat a failed load as a cache hit so the caller still syncs: that is
      // the path most likely to recover.
      return true;
    } finally {
      if (currentBrandRef.current === sessionBrandId) setIsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    // Mirrors CultivarsProvider: no brand means no session, so every call in
    // bootstrap would 401. The effect re-runs when the brand lands.
    if (!sessionBrandId) return;

    let isMounted = true;

    const bootstrap = async () => {
      const servedFromCache = await loadStandardsFromCache();
      if (!isMounted) return;
      if (servedFromCache) await syncStandardsToIndexedDB();

      if (isMounted) {
        const updatedStandards = await getAllStandards(sessionBrandId);
        if (isMounted) setStandards(updatedStandards);
      }
    };

    void bootstrap();
    return () => { isMounted = false; };
  }, [loadStandardsFromCache, syncStandardsToIndexedDB, sessionBrandId]);

  useEntitySync(SSE_ENTITIES.standards, () => {
    void (async () => {
      await syncStandardsToIndexedDB();

      const updatedStandards = await getAllStandards(sessionBrandId);
      if (currentBrandRef.current !== sessionBrandId) return;
      setStandards(updatedStandards);
    })();
  });

  const refetch = useCallback(async () => {
    setIsLoading(true);
    await syncStandardsToIndexedDB();
    await loadStandardsFromCache();
  }, [syncStandardsToIndexedDB, loadStandardsFromCache]);

  const syncBrsStandards = useCallback(async () => {
    const isCurrent = () => currentBrandRef.current === sessionBrandId;
    setBrsStandardsLoading(true);
    try {
      const data = await getBrsStandards(sessionBrandId, isCurrent);
      if (!isCurrent()) return;
      setBrsStandards(data);
      setBrsStandardsError(null);
    } catch (err) {
      // Keep whatever the cache gave us: an offline sync must not collapse into an
      // empty list, which reads as a brand with no standards at all.
      console.error("[StandardsProvider] BRS standards sync failed:", err);
      if (!isCurrent()) return;
      setBrsStandardsError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      if (isCurrent()) setBrsStandardsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    if (!sessionBrandId || canSellBrs) return;

    let isMounted = true;

    void (async () => {
      const cached = await getCachedBrsStandards(sessionBrandId);
      if (!isMounted) return;
      if (cached.length > 0) setBrsStandards(cached);
      await syncBrsStandards();
    })();

    return () => { isMounted = false; };
  }, [sessionBrandId, canSellBrs, syncBrsStandards, refreshAt]);

  useEntitySync(SSE_ENTITIES.standards, () => {
    if (canSellBrs) return;
    void syncBrsStandards();
  });

  return (
    <StandardsContext.Provider
      value={{
        standards,
        isLoading,
        error,
        refetch,
        brsStandards,
        brsStandardsLoading,
        brsStandardsError,
      }}
    >
      {children}
    </StandardsContext.Provider>
  );
}
