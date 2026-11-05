import { useState, useEffect, useCallback, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type PartnerResponse,
  type Brand,
  type PartnerBrand,
  type CreatePartnerRequest,
  type UpdatePartnerRequest,
  type CreateBrandRequest,
  type UpdateBrandRequest,
  type CreatePartnerBrandRequest,
  type UpdatePartnerBrandRequest,
  PartnersContext,
  PartnersRepository
} from "@/features/partners";

export function PartnersProvider({ children }: { children: ReactNode }) {
  const [partners, setPartners] = useState<PartnerResponse[]>([]);
  const [allBrands, setAllBrands] = useState<Brand[]>([]);
  const [allCodes, setAllCodes] = useState<PartnerBrand[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isBrandsLoading, setIsBrandsLoading] = useState<boolean>(true);
  const [isCodesLoading, setIsCodesLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | string | null>(null);
  const { isAuthenticated } = useAuth();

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

  const runBrandsSync = useCallback(async () => {
    try {
      const updatedBrands = await PartnersRepository.syncAllBrandsWithServer();
      setAllBrands(updatedBrands);
    } catch (err) {
      console.error("[PartnersProvider] Brands sync failed background task", err);
    }
  }, []);

  const runCodesSync = useCallback(async () => {
    try {
      const updatedCodes = await PartnersRepository.syncAllCodesWithServer();
      setAllCodes(updatedCodes);
    } catch (err) {
      console.error("[PartnersProvider] Codes sync failed background task", err);
    }
  }, []);

  useEffect(() => {
    // Roda de novo quando o login termina: entrar é navegação no cliente, então este provider da
    // raiz nunca remonta e a busca anterior ao login nunca se repetiria.
    if (!isAuthenticated) return;

    let isMounted = true;

    const boot = async () => {
      setIsLoading(true);
      setIsBrandsLoading(true);
      setIsCodesLoading(true);

      const [cachedPartners, cachedBrands, cachedCodes] = await Promise.all([
        PartnersRepository.getCachedPartners(),
        PartnersRepository.getCachedAllBrands(),
        PartnersRepository.getCachedAllCodes(),
      ]);
      if (isMounted && cachedPartners.length > 0) {
        setPartners(cachedPartners);
        setIsLoading(false);
      }
      if (isMounted && cachedBrands.length > 0) {
        setAllBrands(cachedBrands);
        setIsBrandsLoading(false);
      }
      if (isMounted && cachedCodes.length > 0) {
        setAllCodes(cachedCodes);
        setIsCodesLoading(false);
      }

      await Promise.all([runBackgroundSync(), runBrandsSync(), runCodesSync()]);
      if (isMounted) {
        setIsLoading(false);
        setIsBrandsLoading(false);
        setIsCodesLoading(false);
      }
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, runBrandsSync, runCodesSync, isAuthenticated]);

  // Sincronização em segundo plano sem espera, como nos providers irmãos.
  useEntitySync(SSE_ENTITIES.partners, () => {
    void runBackgroundSync();
  });

  useEntitySync(SSE_ENTITIES.brands, () => {
    void runBrandsSync();
  });

  useEntitySync(SSE_ENTITIES.partnerBrands, () => {
    void runCodesSync();
  });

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

  const createBrand = async (partnerId: string, data: CreateBrandRequest) => {
    const fresh = await PartnersRepository.createBrand(partnerId, data);
    setAllBrands(prev => [...prev, fresh]);
  };

  const updateBrand = async (id: string, data: UpdateBrandRequest) => {
    const updated = await PartnersRepository.updateBrand(id, data);
    setAllBrands(prev => prev.map(b => b.id === id ? updated : b));
  };

  // Excluir uma marca também exclui no servidor os códigos do próprio dono.
  const removeBrand = async (id: string) => {
    await PartnersRepository.deleteBrand(id);
    setAllBrands(prev => prev.filter(b => b.id !== id));
    void runCodesSync();
  };

  // O codes_count de uma marca muda com os códigos, então toda gravação de código ressincroniza as marcas.
  const createCode = async (data: CreatePartnerBrandRequest) => {
    const fresh = await PartnersRepository.createCode(data);
    setAllCodes(prev => [...prev, fresh]);
    void runBrandsSync();
  };

  const updateCode = async (id: string, data: UpdatePartnerBrandRequest) => {
    const updated = await PartnersRepository.updateCode(id, data);
    setAllCodes(prev => prev.map(c => c.id === id ? updated : c));
    void runBrandsSync();
  };

  const removeCode = async (id: string) => {
    await PartnersRepository.deleteCode(id);
    setAllCodes(prev => prev.filter(c => c.id !== id));
    void runBrandsSync();
  };

  // Estável de propósito: os diálogos de formulário listam os dois nos effects de reset, e uma
  // identidade nova por render apagaria um formulário aberto.
  const suggestCode = useCallback(() => PartnersRepository.suggestCode(), []);

  const getDefaultBrsBrandInfo = useCallback(() => PartnersRepository.getDefaultBrsBrandInfo(), []);

  return (
    <PartnersContext.Provider
      value={{
        partners, partnersCount: partners.length,
        allBrands, allCodes,
        isLoading, isBrandsLoading, isCodesLoading, error,
        create, update, remove, refetch: runBackgroundSync,
        createBrand, updateBrand, removeBrand,
        refetchBrands: runBrandsSync,
        getDefaultBrsBrandInfo,
        createCode, updateCode, removeCode,
        refetchCodes: runCodesSync,
        suggestCode,
      }}
    >
      {children}
    </PartnersContext.Provider>
  );
}
