import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type CultivarResponse, 
  type CultivarDetailsResponse, 
  type CultivarCreateRequest,
  type CultivarUpdateRequest,
  type CultivarDetailsRequest,
  CultivarsContext ,
  CultivarsRepository
} from "@/features/cultivars";

export function CultivarsProvider({ children }: { children: ReactNode }) {
  const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
  const [cultivarsCount, setCultivarsCount] = useState<number>(0);
  const [cultivarId, setCultivarIdState] = useState<string | null>(null);
  const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
  
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDetailsLoading, setIsDetailsLoading] = useState<boolean>(false);
  const [error, setError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();
  const { isAuthenticated } = useAuth();

  // Unified background sync trigger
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
      const cached = await CultivarsRepository.getCachedCultivars();
      if (isMounted && cached.length > 0) {
        setCultivars(cached);
        setCultivarsCount(cached.length);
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
    if (lastEvent && ["sync", "cultivars", "cultivar_details"].includes(lastEvent.entity)) {
      void runBackgroundSync().then(async () => {
        if (cultivarId) {
          const freshDetails = await CultivarsRepository.getCachedDetailsByCultivarID(cultivarId);
          setDetails(freshDetails);
        }
      });
    }
  }, [lastEvent, cultivarId, runBackgroundSync]);

  // Load selected details view
  useEffect(() => {
    if (!cultivarId) {
      setDetails(null);
      return;
    }
    
    let isMounted = true;
    setIsDetailsLoading(true); // ★ Usa o carregamento isolado aqui
    setError(null);

    const loadDetails = async () => {
      try {
        const currentDetails = await CultivarsRepository.getCachedDetailsByCultivarID(cultivarId);
        if (isMounted && currentDetails) {
          setDetails(currentDetails);
        }
      } catch {
        if (isMounted) setError("Falha ao carregar detalhes contextuais.");
      } finally {
        if (isMounted) setIsDetailsLoading(false); // ★ Desliga o carregamento isolado
      }
    };

    void loadDetails();
    return () => { isMounted = false; };
  }, [cultivarId]);

  // Context View Drawer Control
  const setCultivarId = useCallback((id: string | null) => {
    setCultivarIdState(id);
    if (!id) { setDetails(null); setError(null); }
  }, []);

  // API Call abstractions mapped directly into context values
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
        cultivars, cultivarsCount, details, cultivarId, setCultivarId, isLoading, 
        isDetailsLoading, error, refetch: runBackgroundSync, create, update, remove, saveDetails, removeDetails
      }}
    >
      {children}
    </CultivarsContext.Provider>
  );
}
