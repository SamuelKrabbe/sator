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
  const [selectedPartnerId, setSelectedPartnerIdState] = useState<string | null>(null);
  const [brands, setBrands] = useState<PartnerBrand[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBrandsLoading, setIsBrandsLoading] = useState<boolean>(false);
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

  // Background sync trigger (brands of the selected partner)
  const runBrandsSync = useCallback(async (partnerId: string) => {
    try {
      const updatedBrands = await PartnersRepository.syncBrandsWithServer(partnerId);
      setBrands(updatedBrands);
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
      // Load local cache instantly for instantaneous rendering
      const cached = await PartnersRepository.getCachedPartners();
      if (isMounted && cached.length > 0) {
        setPartners(cached);
        setIsLoading(false);
      }

      // Perform silent background update
      await runBackgroundSync();
      if (isMounted) setIsLoading(false);
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, isAuthenticated]);

  // Real-time Update Lifecycle (SSE Listener)
  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "partners") {
      void runBackgroundSync();
    }

    if (lastEvent.entity === "partner_brands" && selectedPartnerId) {
      void runBrandsSync(selectedPartnerId);
    }
  }, [lastEvent, selectedPartnerId, runBackgroundSync, runBrandsSync]);

  // Load brands for the selected partner
  useEffect(() => {
    if (!selectedPartnerId) {
      setBrands([]);
      return;
    }

    let isMounted = true;
    setIsBrandsLoading(true);
    setError(null);

    const loadBrands = async () => {
      try {
        const cached = await PartnersRepository.getCachedBrandsByPartnerID(selectedPartnerId);
        if (isMounted && cached.length > 0) {
          setBrands(cached);
          setIsBrandsLoading(false);
        }

        await runBrandsSync(selectedPartnerId);
      } catch {
        if (isMounted) setError("Falha ao carregar marcas do parceiro.");
      } finally {
        if (isMounted) setIsBrandsLoading(false);
      }
    };

    void loadBrands();
    return () => { isMounted = false; };
  }, [selectedPartnerId, runBrandsSync]);

  const setSelectedPartnerId = useCallback((id: string | null) => {
    setSelectedPartnerIdState(id);
    if (!id) { setBrands([]); setError(null); }
  }, []);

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

  const createBrand = async (data: CreatePartnerBrandRequest) => {
    if (!selectedPartnerId) {
      throw new Error("Não foi possível salvar: Nenhum parceiro ativo selecionado.");
    }
    const fresh = await PartnersRepository.createPartnerBrand(selectedPartnerId, data);
    setBrands(prev => [...prev, fresh]);
  };

  const updateBrand = async (id: string, data: UpdatePartnerBrandRequest) => {
    const updated = await PartnersRepository.updatePartnerBrand(id, data);
    setBrands(prev => prev.map(b => b.id === id ? updated : b));
  };

  const removeBrand = async (id: string) => {
    await PartnersRepository.deletePartnerBrand(id);
    setBrands(prev => prev.filter(b => b.id !== id));
  };

  const suggestBrandCode = async () => PartnersRepository.suggestPartnerBrandCode();

  const getDefaultBrsBrandInfo = async () => PartnersRepository.getDefaultBrsBrandInfo();

  return (
    <PartnersContext.Provider
      value={{
        partners, partnersCount: partners.length,
        brands, brandsCount: brands.length,
        selectedPartnerId, setSelectedPartnerId,
        isLoading, isBrandsLoading, error,
        create, update, remove, refetch: runBackgroundSync,
        createBrand, updateBrand, removeBrand,
        refetchBrands: () => selectedPartnerId ? runBrandsSync(selectedPartnerId) : Promise.resolve(),
        suggestBrandCode,
        getDefaultBrsBrandInfo,
      }}
    >
      {children}
    </PartnersContext.Provider>
  );
}
