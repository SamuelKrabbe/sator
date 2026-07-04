import { useEffect, useState, useCallback } from "react";
import { getPartners, countPartners } from "@/api/partners";
import { useEvents } from "@/contexts/events";
import type { PartnerResponse } from "@/types";
import {
  getAllPartners,
  savePartners,
  deleteAllPartners,
} from "@/stores/partnerStore";

export function usePartners() {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [partnersCount, setPartnersCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { lastEvent } = useEvents();

  const loadFromCache = useCallback(async () => {
    try {
      const cached = await getAllPartners();
      if (cached.length > 0) {
        setPartners(cached);
        setPartnersCount(cached.length);
        setIsLoading(false);
      }
    } catch {
      // Cache miss is fine
    }
  }, []);

  const refetch = useCallback(async () => {
    try {
      const [data, count] = await Promise.all([getPartners({}), countPartners()]);
      const result = data ?? [];
      setPartners(result);
      setPartnersCount(count ?? 0);
      // Sync cache: replace all
      await deleteAllPartners();
      await savePartners(result);
    } catch (err) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setIsLoading(false);
    }
  }, []);

  // On mount: serve cache immediately, then fetch fresh data
  useEffect(() => {
    loadFromCache().then(refetch);
  }, [loadFromCache]); // eslint-disable-line react-hooks/exhaustive-deps

  // Invalidate on SSE partner events
  useEffect(() => {
    if (!lastEvent) return;
    if (lastEvent.entity === "partners") {
      refetch();
    }
  }, [lastEvent]); // eslint-disable-line react-hooks/exhaustive-deps

  return { partners, partnersCount, isLoading, error, refetch };
}
