import { useEffect, useState, useCallback } from "react";
import { getCultivars, countCultivars } from "@/api/cultivars";
import { useEvents } from "@/contexts/events";
import type { CultivarResponse } from "@/types";
import {
  getAllCultivars,
  saveCultivars,
  deleteAllCultivars,
} from "@/stores/cultivarStore";

export function useCultivars() {
  const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
  const [cultivarsCount, setCultivarsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { events } = useEvents();

  // Load from cache first, then sync from API in background
  const loadFromCache = useCallback(async () => {
    try {
      const cached = await getAllCultivars();
      if (cached.length > 0) {
        setCultivars(cached);
        setCultivarsCount(cached.length);
        setIsLoading(false);
      }
    } catch {
      // Cache miss is fine, API fetch will follow
    }
  }, []);

  const refetch = useCallback(async () => {
    try {
      const [data, count] = await Promise.all([getCultivars(), countCultivars()]);
      const result = data ?? [];
      setCultivars(result);
      setCultivarsCount(count ?? 0);
      // Sync cache: replace all
      await deleteAllCultivars();
      await saveCultivars(result);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, []);

  // On mount: serve cache immediately, then fetch fresh data
  useEffect(() => {
    loadFromCache().then(refetch);
  }, [loadFromCache, refetch]);

  // Invalidate on SSE cultivar events
  useEffect(() => {
    const last = events[0];
    if (!last) return;
    if (last.entity === "cultivar") {
      refetch();
    }
  }, [events, refetch]);

  return { cultivars, cultivarsCount, isLoading, error, refetch };
}
