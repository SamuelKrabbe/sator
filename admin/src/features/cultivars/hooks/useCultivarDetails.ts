import { useState, useEffect, useCallback } from "react";
import type { CultivarDetailsResponse, CultivarDetailsRequest } from "@/features/cultivars/types";
import {
  getCultivarDetailsByCultivarID,
  createCultivarDetails,
  updateCultivarDetails,
  deleteCultivarDetails,
} from "@/features/cultivars/api";

export function useCultivarDetails(cultivarId: string | null) {
  const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    if (!cultivarId) return;
    setIsLoading(true);
    setError(null);
    try {
      const data = await getCultivarDetailsByCultivarID(cultivarId);
      setDetails(data);
    } catch {
      setDetails(null);
      setError("No Cultivar Details found.");
    } finally {
      setIsLoading(false);
    }
  }, [cultivarId]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const save = async (data: CultivarDetailsRequest) => {
    if (!cultivarId) return;
    if (details) {
      const updated = await updateCultivarDetails(cultivarId, data);
      setDetails(updated);
    } else {
      const created = await createCultivarDetails(cultivarId, data);
      setDetails(created);
    }
  };

  const remove = async () => {
    if (!cultivarId) return;
    await deleteCultivarDetails(cultivarId);
    setDetails(null);
  };

  return { details, isLoading, error, save, remove, refetch: fetch };
}
