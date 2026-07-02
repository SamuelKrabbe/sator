import { useEffect, useState, useCallback } from "react";
import { useEvents } from "@/lib/events";
import {
  getPartnerBrands,
  createPartnerBrand,
  updatePartnerBrand,
  deletePartnerBrand,
  countPartnerBrands,
  suggestPartnerBrandCode,
} from "@/features/partners/api";
import type {
  PartnerBrand,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
} from "@/features/partners/types";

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

  const create = async (data: CreatePartnerBrandRequest) => {
    if (!partnerId) throw new Error("No partner selected");

    const brand = await createPartnerBrand(partnerId, data);
    setBrands((prev) => [...prev, brand]);
    setBrandsCount((prev) => prev + 1);
  };

  const update = async (id: string, data: UpdatePartnerBrandRequest) => {
    const updated = await updatePartnerBrand(id, data);
    setBrands((prev) => prev.map((b) => (b.id === id ? updated : b)));
  };

  const remove = async (id: string) => {
    await deletePartnerBrand(id);
    setBrands((prev) => prev.filter((b) => b.id !== id));
    setBrandsCount((prev) => prev - 1);
  };
  
  const suggestCode = async () => await suggestPartnerBrandCode();

  return {
    brands,
    brandsCount,
    isLoading,
    error,
    create,
    update,
    remove,
    refetch,
    suggestCode,
  };
}
