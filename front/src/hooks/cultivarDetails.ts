import { useState, useEffect, useCallback } from "react";
import type { CultivarDetailsResponse } from "@/types";
import { getCultivarDetailsByCultivarID } from "@/api/cultivarDetails";
import { useEvents } from "@/contexts/events";
import {
  getCultivarDetailsByCultivarID as getCachedDetailsByCultivarID,
  saveCultivarDetails,
  deleteCultivarDetails,
} from "@/stores/cultivarDetailsStore";

export function useCultivarDetails(cultivarId: string | null) {
  const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { events } = useEvents();

  const loadFromCache = useCallback(async () => {
    if (!cultivarId) return;
    try {
      const cached = await getCachedDetailsByCultivarID(cultivarId);
      if (cached) setDetails(cached);
    } catch {
      // Cache miss is fine
    }
  }, [cultivarId]);

  const fetch = useCallback(async () => {
    if (!cultivarId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await getCultivarDetailsByCultivarID(cultivarId);
      setDetails(data);
      // Update cache: remove old entry, save fresh one
      if (data.id) await deleteCultivarDetails(data.id);
      await saveCultivarDetails(data);
    } catch {
      setDetails(null);
      setError("No Cultivar Details found.");
    } finally {
      setIsLoading(false);
    }
  }, [cultivarId]);

  // On mount / cultivarId change: serve cache first, then fetch
  useEffect(() => {
    loadFromCache().then(fetch);
  }, [loadFromCache, fetch]);

  // Invalidate on SSE cultivar_details events
  useEffect(() => {
    const last = events[0];
    if (!last) return;
    if (last.entity === "cultivar_details" || last.entity === "cultivar") {
      fetch();
    }
  }, [events, fetch]);

  return { details, isLoading, error, refetch: fetch };
}
