import { useEffect, useState, useCallback } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { 
  type PartnerResponse, 
  getPartners, 
} from "@/features/partners";

export function usePartners() {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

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

  useEntitySync(SSE_ENTITIES.partners, refetch);

  return { partners, isLoading, error, refetch };
}
