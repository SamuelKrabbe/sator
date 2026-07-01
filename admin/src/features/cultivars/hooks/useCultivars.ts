import { useEffect, useState, useCallback } from "react";
import { useEvents } from "@/lib/events";
import { getCultivars, createCultivar, updateCultivar, deleteCultivar, countCultivars } from "@/features/cultivars/api";
import type { CreateCultivarRequest, CultivarResponse, UpdateCultivarRequest } from "@/features/cultivars/types";

export function useCultivars() {
  const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
  const [cultivarsCount, setCultivarsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { lastEvent } = useEvents();

  const refetch = useCallback(() => {
    Promise.all([getCultivars(), countCultivars()])
      .then(([data, count]) => {
        setCultivars(data ?? []);
        setCultivarsCount(count ?? 0);
      })
      .catch(setError)
      .finally(() => setIsLoading(false));
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  useEffect(() => {
    if (!lastEvent) return;
    if (lastEvent.entity === "cultivars") {
      refetch();
    }
  }, [lastEvent, refetch]);

  const create = async (data: CreateCultivarRequest) => {
    const newCultivar = await createCultivar(data);
    setCultivars((prev) => [...prev, newCultivar]);
    setCultivarsCount((prev) => prev + 1);
  };

  const update = async (id: string, data: UpdateCultivarRequest) => {
    const updated = await updateCultivar(id, data);
    setCultivars((prev) => prev.map((c) => (c.id === id ? updated : c)));
  };

  const remove = async (id: string) => {
    await deleteCultivar(id);
    setCultivars((prev) => prev.filter((c) => c.id !== id));
    setCultivarsCount((prev) => prev - 1);
  };

  return { cultivars, cultivarsCount, isLoading, error, create, update, remove, refetch };
}
