import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import { useCultivars } from "@/features/cultivars";
import {
    type CultivarDetailsResponse,
    getCultivarDetailsByCultivarID,
    getCachedDetailsByCultivarID,
    saveCultivarDetails,
    deleteCultivarDetails,
    CultivarDetailsContext
} from "@/features/cultivars";

export function CultivarDetailsProvider({ children }: { children: ReactNode }) {
    const { cultivars } = useCultivars();
    const { lastEvent } = useEvents();

    const [cultivarId, setCultivarIdState] = useState<string | null>(null);
    const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<Error | null>(null);

    const syncDetailsToIndexedDB = useCallback(async (items = cultivars) => {
        if (!items.length) return;
        try {
            const allDetails = await Promise.all(
                items.map(c => getCultivarDetailsByCultivarID(c.id))
            );
            for (const detail of allDetails) {
                if (detail && detail.id) {
                    await deleteCultivarDetails(detail.id);
                    await saveCultivarDetails(detail);
                }
            }
        } catch (err) {
            console.error("[CultivarDetailsProvider] Background sync failed:", err);
        }
    }, [cultivars]);

    const setCultivarId = useCallback((id: string | null) => {
        setCultivarIdState(id);
        if (!id) {
            setDetails(null);
        }
    }, []);

    // EAGER BOOTSTRAP: Instant local render (<50ms) -> silent network sync
    const loadDetailsFromCache = useCallback(async (id: string) => {
        setIsLoading(true);
        setError(null);
        try {
            const cachedData = await getCachedDetailsByCultivarID(id);
            if (cachedData) {
                setDetails(cachedData);
            } else {
                // Fallback: If cache missed, fetch from network and save to DB
                const networkData = await getCultivarDetailsByCultivarID(id);
                setDetails(networkData);
                if (networkData?.id) {
                    await deleteCultivarDetails(networkData.id);
                    await saveCultivarDetails(networkData);
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (cultivars.length > 0) {
            void syncDetailsToIndexedDB(cultivars);
        }
    }, [cultivars, syncDetailsToIndexedDB]);

    useEffect(() => {
        if (!cultivarId) return;
        void loadDetailsFromCache(cultivarId);
    }, [cultivarId, loadDetailsFromCache]);

    // SSE LISTENER: Handle background updates safely across async boundaries
    useEffect(() => {
        if (!lastEvent) return;

        if (["cultivar", "cultivar_details", "sync"].includes(lastEvent.entity)) {
            const handleSSE = async () => {
                await syncDetailsToIndexedDB(cultivars);
                
                if (cultivarId) {
                    const updated = await getCachedDetailsByCultivarID(cultivarId);
                    if (updated) setDetails(updated);
                }
            };

            void handleSSE();
        }
    }, [lastEvent, cultivars, cultivarId, syncDetailsToIndexedDB]);

    return (
        <CultivarDetailsContext.Provider 
            value={{ 
                details, 
                isLoading, 
                error, 
                cultivarId, 
                setCultivarId, 
                refetch: () => syncDetailsToIndexedDB(cultivars) 
            }}
        >
            {children}
        </CultivarDetailsContext.Provider>
    );
}
