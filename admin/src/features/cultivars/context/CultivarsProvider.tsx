import { useState, useEffect, useCallback, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type CultivarResponse,
  type CultivarDetailsResponse,
  type CultivarCreateRequest,
  type CultivarUpdateRequest,
  type CultivarDetailsRequest,
  type SpeciesOption,
  CultivarsContext ,
  CultivarsRepository,
  getCultivarSpecies
} from "@/features/cultivars";

export function CultivarsProvider({ children }: { children: ReactNode }) {
  const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
  const [cultivarsCount, setCultivarsCount] = useState<number>(0);
  const [species, setSpecies] = useState<SpeciesOption[]>([]);
  const [cultivarId, setCultivarIdState] = useState<string | null>(null);
  const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
  
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDetailsLoading, setIsDetailsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | string | null>(null);
  const { isAuthenticated } = useAuth();

  const runBackgroundSync = useCallback(async () => {
    try {
      const updatedCultivars = await CultivarsRepository.syncDomainWithServer();
      setCultivars(updatedCultivars);
      setCultivarsCount(updatedCultivars.length);
      setError(null);
    } catch (err) {
      console.error("[CultivarsProvider] Sync failed background task", err);
      setError(err instanceof Error ? err : "Falha ao sincronizar cultivares.");
    }
  }, []);

  useEffect(() => {
    // Reruns once login completes: sign-in is a client-side nav, so this app-root
    // provider never remounts and the pre-login fetch would never retry.
    if (!isAuthenticated) return;

    let isMounted = true;

    const boot = async () => {
      setIsLoading(true);
      const cached = await CultivarsRepository.getCachedCultivars();
      if (isMounted && cached.length > 0) {
        setCultivars(cached);
        setCultivarsCount(cached.length);
        setIsLoading(false);
      }

      await runBackgroundSync();
      if (isMounted) setIsLoading(false);
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, isAuthenticated]);

  useEffect(() => {
    // Same boot guard. The species list is a fixed reference table, so one fetch is
    // enough — no cache, no SSE re-sync.
    if (!isAuthenticated) return;

    let isMounted = true;
    void (async () => {
      try {
        const fetched = await getCultivarSpecies();
        if (isMounted) setSpecies(fetched);
      } catch (err) {
        console.error("[CultivarsProvider] Failed to load species list", err);
      }
    })();
    return () => { isMounted = false; };
  }, [isAuthenticated]);

  useEntitySync(SSE_ENTITIES.cultivars, () => {
    void runBackgroundSync().then(async () => {
      if (cultivarId) {
        const freshDetails = await CultivarsRepository.getCachedDetailsByCultivarID(cultivarId);
        setDetails(freshDetails);
      }
    });
  });

  useEffect(() => {
    if (!cultivarId) {
      setDetails(null);
      return;
    }

    let isMounted = true;
    setIsDetailsLoading(true);
    setError(null);
    setDetails(null);

    // A late answer for a cultivar the drawer has since left must not land on the
    // current one, hence the isMounted checks after every await.
    const loadDetails = async () => {
      try {
        const fresh = await CultivarsRepository.refreshDetails(cultivarId);
        if (isMounted) setDetails(fresh);
      } catch (networkErr) {
        console.error("[CultivarsProvider] Fresh details fetch failed, using the cache", networkErr);
        try {
          const cached = await CultivarsRepository.getCachedDetailsByCultivarID(cultivarId);
          if (isMounted) setDetails(cached);
        } catch {
          if (isMounted) setError("Falha ao carregar detalhes contextuais.");
        }
      } finally {
        if (isMounted) setIsDetailsLoading(false);
      }
    };

    void loadDetails();
    return () => { isMounted = false; };
  }, [cultivarId]);

  const setCultivarId = useCallback((id: string | null) => {
    setCultivarIdState(id);
    if (!id) { setDetails(null); setError(null); }
  }, []);

  const create = async (data: CultivarCreateRequest) => {
    const fresh = await CultivarsRepository.createCultivar(data);
    setCultivars(prev => [...prev, fresh]);
    setCultivarsCount(prev => prev + 1);
  };

  const update = async (id: string, data: CultivarUpdateRequest) => {
    const updated = await CultivarsRepository.updateCultivar(id, data);
    setCultivars(prev => prev.map(c => c.id === id ? updated : c));
  };

  const remove = async (id: string) => {
    await CultivarsRepository.deleteCultivar(id);
    setCultivars(prev => prev.filter(c => c.id !== id));
    setCultivarsCount(prev => prev - 1);
  };

  const saveDetails = useCallback(async (data: CultivarDetailsRequest) => {
    if (!cultivarId) {
      throw new Error("Não foi possível salvar: Nenhuma cultivar ativa selecionada.");
    }
    
    const isEditing = Boolean(details && details.id);
    const updatedDetails = await CultivarsRepository.saveDetails(cultivarId, data, isEditing);
    
    setDetails(updatedDetails);
  }, [cultivarId, details]);

  const removeDetails = async () => {
    if (!cultivarId || !details?.id) return;
    await CultivarsRepository.deleteDetails(cultivarId, details.id);
    setDetails(null);
  };

  return (
    <CultivarsContext.Provider 
      value={{
        cultivars, cultivarsCount, species, details, cultivarId, setCultivarId, isLoading,
        isDetailsLoading, error, refetch: runBackgroundSync, create, update, remove, saveDetails, removeDetails
      }}
    >
      {children}
    </CultivarsContext.Provider>
  );
}
