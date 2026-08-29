import { useEffect, useState, useCallback } from "react";
import { useEvents } from "@/features/events";
import { 
  type PartnerResponse, 
  getPartners, 
} from "@/features/partners";

export function usePartners() {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { lastEvent } = useEvents();

  const refetch = useCallback(() => {
    Promise.all([getPartners({})])
      .then(([data]) => {
        setPartners(data ?? []);
      })
      .catch(setError)
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  useEffect(() => {
    if (!lastEvent) return;
    if (lastEvent.entity === "partners") {
      refetch();
    }
  }, [lastEvent, refetch]);

  return { partners, isLoading, error, refetch };
}
