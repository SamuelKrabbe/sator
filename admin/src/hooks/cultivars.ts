import { useEffect, useState } from "react";
import { getCultivars, createCultivar, updateCultivar, deleteCultivar } from "@/api/cultivars";
import type { Cultivar } from "@/types";

export function useCultivars() {
  const [cultivars, setCultivars] = useState<Cultivar[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    getCultivars()
      .then(data => setCultivars(data ?? []))
      .catch(setError)
      .finally(() => setIsLoading(false));
  }, []);


  const create = async (data: { name: string; pms_podium: string; pms_golden: string }) => {
    const newCultivar = await createCultivar(data);
    setCultivars((prev) => [...prev, newCultivar]);
  };

  const update = async (id: string, data: { name: string; pms_podium: string; pms_golden: string }) => {
    const updated = await updateCultivar(id, data);
    setCultivars((prev) => prev.map((c) => (c.id === id ? updated : c)));
  };

  const remove = async (id: string) => {
    await deleteCultivar(id);
    setCultivars((prev) => prev.filter((c) => c.id !== id));
  };
  return { cultivars, isLoading, error, create, update, remove };
}
