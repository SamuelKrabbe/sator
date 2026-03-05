import { useEffect, useState, useCallback } from "react";
import { getPartners, createPartner, updatePartner, deletePartner, countPartners } from "@/api/partners";
import { useEvents } from "@/contexts/events";
import type { CreatePartnerRequest, PartnerResponse, UpdatePartnerRequest } from "@/types";

export function usePartners() {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [partnersCount, setPartnersCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const { events } = useEvents();

  const refetch = useCallback(() => {
    Promise.all([getPartners({ is_active: true }), countPartners()])
      .then(([data, count]) => {
        setPartners(data ?? []);
        setPartnersCount(count ?? 0);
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
    if (last.entity === "partner") {
      refetch();
    }
  }, [events, refetch]);

  const create = async (data: CreatePartnerRequest) => {
    const newPartner = await createPartner(data);
    setPartners((prev) => [...prev, newPartner]);
    setPartnersCount((prev) => prev + 1);
  };

  const update = async (id: string, data: UpdatePartnerRequest) => {
    const updated = await updatePartner(id, data);
    setPartners((prev) => prev.map((c) => (c.id === id ? updated : c)));
  };

  const remove = async (id: string) => {
    await deletePartner(id);
    setPartners((prev) => prev.filter((c) => c.id !== id));
    setPartnersCount((prev) => prev - 1);
  };

  return { partners, partnersCount, isLoading, error, create, update, remove, refetch };
}
