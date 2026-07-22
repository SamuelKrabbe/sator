import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import {
  type CultivarResponse,
  type CultivarOptions,
  type CultivarDetailsResponse,
  getCultivars,
  getCultivarsWithDetails,
  getAllCultivars,
  saveCultivars,
  deleteAllCultivars,
  getCultivarDetailsByCultivarID,
  getCachedDetailsByCultivarID,
  saveCultivarDetails,
  deleteAllCultivarDetails,
  CultivarsContext
} from "@/features/cultivars";

export function CultivarsProvider({ children }: { children: ReactNode }) {
    // --- CULTIVARS STATE ---
    const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
    const [cultivarsCount, setCultivarsCount] = useState<number>(0);
    
    // --- DETAILS STATE ---
    const [cultivarId, setCultivarIdState] = useState<string | null>(null);
    const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
    
    // --- SHARED STATUS ---
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<Error | string | null>(null);
    const { lastEvent } = useEvents();

    const cultivarOptions: CultivarOptions[] = cultivars.map(c => ({
        label: c.name,
        value: c.name.toString()
    }));

    // PURE BACKGROUND SYNC: Fetches cultivars + details in one request and dumps to IndexedDB
    const syncDomainToIndexedDB = useCallback(async () => {
        try {
            const detailedList = await getCultivarsWithDetails();

            const cultivarsToCache: CultivarResponse[] = [];
            const detailsToCache: CultivarDetailsResponse[] = [];
            for (const item of detailedList) {
                const { details, ...baseCultivar } = item;
                cultivarsToCache.push(baseCultivar);
                if (details) detailsToCache.push(details);
            }

            await deleteAllCultivars();
            if (cultivarsToCache.length > 0) {
                await saveCultivars(cultivarsToCache);
            }

            await deleteAllCultivarDetails();
            for (const detail of detailsToCache) {
                await saveCultivarDetails(detail);
            }
        } catch (err) {
            console.error("[CultivarsProvider] Background sync failed:", err);
        }
    }, []);

    // BOOTSTRAP CULTIVARS FROM CACHE
    const loadCultivarsFromCache = useCallback(async () => {
        try {
            const cached = await getAllCultivars();
            if (cached.length > 0) {
                setCultivars(cached);
                setCultivarsCount(cached.length);
            } else {
                const data = await getCultivars();
                const result = data ?? [];
                setCultivars(result);
                setCultivarsCount(result.length);
                if (result.length > 0) {
                    await deleteAllCultivars();
                    await saveCultivars(result);
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setIsLoading(false);
        }
    }, []);

    // 3. UI HANDLER: Instant cleanup when opening/closing details drawer
    const setCultivarId = useCallback((id: string | null) => {
        setCultivarIdState(id);
        if (!id) setDetails(null);
    }, []);

    // 4. EAGER BOOTSTRAP: Load cache immediately -> silent background sync of EVERYTHING
    useEffect(() => {
        let isMounted = true;
        
        const bootstrap = async () => {
            await loadCultivarsFromCache();
            await syncDomainToIndexedDB();
            
            if (isMounted) {
                const updatedCultivars = await getAllCultivars();
                if (updatedCultivars.length > 0) {
                    setCultivars(updatedCultivars);
                    setCultivarsCount(updatedCultivars.length);
                }
            }
        };

        void bootstrap();
        return () => { isMounted = false; };
    }, [loadCultivarsFromCache, syncDomainToIndexedDB]);

    // 5. READ DETAILS FROM CACHE WHEN ID CHANGES
    useEffect(() => {
        if (!cultivarId) return;
        
        let isMounted = true;
        setIsLoading(true);
        
        getCachedDetailsByCultivarID(cultivarId)
            .then(cachedData => {
                if (isMounted) {
                    if (cachedData) setDetails(cachedData);
                    else {
                        // Fallback network read if cache missed
                        getCultivarDetailsByCultivarID(cultivarId).then(data => {
                            setDetails(data);
                            if (data?.id) saveCultivarDetails(data);
                        });
                    }
                }
            })
            .catch(() => { if (isMounted) setError("Erro ao carregar detalhes."); })
            .finally(() => { if (isMounted) setIsLoading(false); });

        return () => { isMounted = false; };
    }, [cultivarId]);

    // 6. SINGLE SSE LISTENER: Re-syncs domain silently when server updates
    useEffect(() => {
        if (!lastEvent) return;
        
        if (["sync", "cultivars", "cultivar_details"].includes(lastEvent.entity)) {
            const handleSSE = async () => {
                await syncDomainToIndexedDB();
                
                // Refresh cultivars state
                const updatedCultivars = await getAllCultivars();
                if (updatedCultivars.length > 0) {
                    setCultivars(updatedCultivars);
                    setCultivarsCount(updatedCultivars.length);
                }
                
                // Refresh active detail view if open
                if (cultivarId) {
                    const updatedDetail = await getCachedDetailsByCultivarID(cultivarId);
                    if (updatedDetail) setDetails(updatedDetail);
                }
            };
            void handleSSE();
        }
    }, [lastEvent, cultivarId, syncDomainToIndexedDB]);

    const handleRefetch = useCallback(async () => {
        setIsLoading(true);
        await syncDomainToIndexedDB();
        await loadCultivarsFromCache();
    }, [syncDomainToIndexedDB, loadCultivarsFromCache]);

    return (
        <CultivarsContext.Provider 
            value={{ 
                cultivars, 
                cultivarOptions, 
                cultivarsCount, 
                details,
                cultivarId,
                setCultivarId,
                isLoading, 
                error, 
                refetch: handleRefetch 
            }}
        >
            {children}
        </CultivarsContext.Provider>
    );
}
