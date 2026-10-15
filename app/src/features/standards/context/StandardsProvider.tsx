import { useState, useEffect, useCallback, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync, useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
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

  // Stamps every row with the session brand, and surfaces a failed sync through
  // error so a caller cannot read it as a successful empty one.
  const syncStandardsToIndexedDB = useCallback(async () => {
    try {
      const data = await getStandards();
      await replaceAllStandards(data, sessionBrandId);
      setError(null);
    } catch (err) {
      console.error("[StandardsProvider] Background sync failed:", err);
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [sessionBrandId]);

  // Reports a cache hit so the caller can skip a background sync that would hit the
  // same endpoint twice.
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
        await replaceAllStandards(result, sessionBrandId);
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

  useEntitySync(SSE_ENTITIES.standards, () => {
    void (async () => {
      await syncStandardsToIndexedDB();

      const updatedStandards = await getAllStandards(sessionBrandId);
      setStandards(updatedStandards);
    })();
  });

  const refetch = useCallback(async () => {
    setIsLoading(true);
    await syncStandardsToIndexedDB();
    await loadStandardsFromCache();
  }, [syncStandardsToIndexedDB, loadStandardsFromCache]);

  const syncBrsStandards = useCallback(async () => {
    setBrsStandardsLoading(true);
    try {
      setBrsStandards(await getBrsStandards(sessionBrandId));
      setBrsStandardsError(null);
    } catch (err) {
      // Keep whatever the cache gave us: an offline sync must not collapse into an
      // empty list, which reads as a brand with no standards at all.
      console.error("[StandardsProvider] BRS standards sync failed:", err);
      setBrsStandardsError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setBrsStandardsLoading(false);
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
