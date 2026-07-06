import { useEffect, useState, useCallback } from "react";
import { useEvents } from "@/features/events";
import {
  type PartnerBrand,
  getPartnerBrands,
  countPartnerBrands
} from "@/features/partners";

export function usePartnerBrands(partnerId: string | null) {
  const [brands, setBrands] = useState<PartnerBrand[]>([]);
  const [brandsCount, setBrandsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(!!partnerId);
  const [error, setError] = useState<Error | null>(null);
  const { lastEvent } = useEvents();

  const [prevPartnerId, setPrevPartnerId] = useState(partnerId);

  if (partnerId !== prevPartnerId) {
    setPrevPartnerId(partnerId);
    setBrands([]);
    setBrandsCount(0);
    setIsLoading(!!partnerId); // True if there's a new ID, false if it's null
    setError(null);
  }

  const refetch = useCallback(async () => {
    if (!partnerId) return;

    setIsLoading(true);
    try {
      const [data, count] = await Promise.all([
        getPartnerBrands(partnerId),
        countPartnerBrands(partnerId),
      ]);
      setBrands(data ?? []);
      setBrandsCount(count ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Failed to fetch data"));
    } finally {
      setIsLoading(false);
    }
  }, [partnerId]);

  useEffect(() => {
    if (partnerId) {
      refetch();
    }
  }, [partnerId, refetch]);

  useEffect(() => {
    if (!lastEvent) return;
    if (lastEvent.entity === "partner_brands") {
      refetch();
    }
  }, [lastEvent, refetch]);

  return {
    brands,
    brandsCount,
    isLoading,
    error,
    refetch,
  };
}
