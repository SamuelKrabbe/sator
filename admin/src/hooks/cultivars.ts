import { useEffect, useState, useCallback } from "react";
import { getCultivars, createCultivar, updateCultivar, deleteCultivar, countCultivars } from "@/api/cultivars";
import { useEvents } from "@/contexts/events";
import type { CultivarResponse } from "@/types";

export function useCultivars() {
  const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
  const [cultivarsCount, setCultivarsCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { events } = useEvents();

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
    const last = events[0]; // newest is first
    if (!last) return;
    if (last.entity === "cultivar") {
      refetch();
    }
  }, [events, refetch]);

  const create = async (data: { name: string; pms_podium: string; pms_golden: string }) => {
    const newCultivar = await createCultivar(data);
    setCultivars((prev) => [...prev, newCultivar]);
    setCultivarsCount((prev) => prev + 1);
  };

  const update = async (id: string, data: { name: string; pms_podium: string; pms_golden: string }) => {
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
