import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type PartnerResponse,
  type PartnerBrand,
  type CreatePartnerRequest,
  type UpdatePartnerRequest,
  type CreatePartnerBrandRequest,
  type UpdatePartnerBrandRequest,
  PartnersContext,
  PartnersRepository
} from "@/features/partners";

export function PartnersProvider({ children }: { children: ReactNode }) {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [allBrands, setAllBrands] = useState<PartnerBrand[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBrandsLoading, setIsBrandsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();
  const { isAuthenticated } = useAuth();

  // Unified background sync trigger (partners list)
  const runBackgroundSync = useCallback(async () => {
    try {
      const updatedPartners = await PartnersRepository.syncPartnersWithServer();
      setPartners(updatedPartners);
      setError(null);
    } catch (err) {
      console.error("[PartnersProvider] Sync failed background task", err);
      setError(err instanceof Error ? err : "Falha ao sincronizar parceiros.");
    }
  }, []);

  // Background sync trigger (every brand, across every partner)
  const runBrandsSync = useCallback(async () => {
    try {
      const updatedBrands = await PartnersRepository.syncAllBrandsWithServer();
      setAllBrands(updatedBrands);
    } catch (err) {
      console.error("[PartnersProvider] Brands sync failed background task", err);
    }
  }, []);

  // Initial Bootstrap Lifecycle
  useEffect(() => {
    // Runs again once login completes: mounted once at app root, so without this
    // guard+dependency the first (pre-login) fetch would never retry, since
    // sign-in is a client-side nav that never remounts this provider.
    if (!isAuthenticated) return;

    let isMounted = true;

    const boot = async () => {
      setIsLoading(true);
      setIsBrandsLoading(true);

      // Load local cache instantly for instantaneous rendering
      const [cachedPartners, cachedBrands] = await Promise.all([
        PartnersRepository.getCachedPartners(),
        PartnersRepository.getCachedAllBrands(),
      ]);
      if (isMounted && cachedPartners.length > 0) {
        setPartners(cachedPartners);
        setIsLoading(false);
      }
      if (isMounted && cachedBrands.length > 0) {
        setAllBrands(cachedBrands);
        setIsBrandsLoading(false);
      }

      // Perform silent background update
      await Promise.all([runBackgroundSync(), runBrandsSync()]);
      if (isMounted) {
        setIsLoading(false);
        setIsBrandsLoading(false);
      }
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, runBrandsSync, isAuthenticated]);

  // Real-time Update Lifecycle (SSE Listener)
  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "partners") {
      // Same fire-and-forget background sync pattern as CultivarsProvider/UsersProvider;
      // the linter's set-state-in-effect heuristic flags this shape here but not there.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void runBackgroundSync();
    }

    if (lastEvent.entity === "partner_brands") {
      void runBrandsSync();
    }
  }, [lastEvent, runBackgroundSync, runBrandsSync]);

  // API Call abstractions mapped directly into context values
  const create = async (data: CreatePartnerRequest) => {
    const fresh = await PartnersRepository.createPartner(data);
    setPartners(prev => [...prev, fresh]);
  };

  const update = async (id: string, data: UpdatePartnerRequest) => {
    const updated = await PartnersRepository.updatePartner(id, data);
    setPartners(prev => prev.map(p => p.id === id ? updated : p));
  };

  const remove = async (id: string) => {
    await PartnersRepository.deletePartner(id);
    setPartners(prev => prev.filter(p => p.id !== id));
  };

  const createBrand = async (partnerId: string, data: CreatePartnerBrandRequest) => {
    const fresh = await PartnersRepository.createPartnerBrand(partnerId, data);
    setAllBrands(prev => [...prev, fresh]);
  };

  const updateBrand = async (id: string, data: UpdatePartnerBrandRequest) => {
    const updated = await PartnersRepository.updatePartnerBrand(id, data);
    setAllBrands(prev => prev.map(b => b.id === id ? updated : b));
  };

  const removeBrand = async (id: string) => {
    await PartnersRepository.deletePartnerBrand(id);
    setAllBrands(prev => prev.filter(b => b.id !== id));
  };

  const suggestBrandCode = async () => PartnersRepository.suggestPartnerBrandCode();

  const getDefaultBrsBrandInfo = async () => PartnersRepository.getDefaultBrsBrandInfo();

  return (
    <PartnersContext.Provider
      value={{
        partners, partnersCount: partners.length,
        allBrands,
        isLoading, isBrandsLoading, error,
        create, update, remove, refetch: runBackgroundSync,
        createBrand, updateBrand, removeBrand,
        refetchBrands: runBrandsSync,
        suggestBrandCode,
        getDefaultBrsBrandInfo,
      }}
    >
      {children}
    </PartnersContext.Provider>
  );
}
