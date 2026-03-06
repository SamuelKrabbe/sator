import { useState, useEffect, useCallback, type ReactNode } from "react";
import type { CultivarDetailsResponse } from "@/types";
import { getCultivarDetailsByCultivarID } from "@/api/cultivarDetails";
import { useEvents } from "@/contexts/events";
import {
    getCultivarDetailsByCultivarID as getCachedDetailsByCultivarID,
    saveCultivarDetails,
    deleteCultivarDetails,
} from "@/stores/cultivarDetailsStore";
import { CultivarDetailsContext } from "@/contexts/cultivarDetails";

export function CultivarDetailsProvider({ children }: { children: ReactNode }) {
    const [cultivarId, setCultivarId] = useState<string | null>(null);
    const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const { lastEvent } = useEvents();

    const loadFromCache = useCallback(async (id: string) => {
        try {
            const cached = await getCachedDetailsByCultivarID(id);
            if (cached) setDetails(cached);
        } catch {
            // Cache miss is fine
        }
    }, []);

    const refetch = useCallback(async (id: string | null = cultivarId) => {
        if (!id) return;
        setIsLoading(true);
        setError(null);
        try {
            const data = await getCultivarDetailsByCultivarID(id);
            setDetails(data);
            if (data.id) await deleteCultivarDetails(data.id);
            await saveCultivarDetails(data);
        } catch {
            setDetails(null);
            setError("No Cultivar Details found.");
        } finally {
            setIsLoading(false);
        }
    }, [cultivarId]);

    useEffect(() => {
        if (!cultivarId) return;
        loadFromCache(cultivarId).then(() => refetch(cultivarId));
    }, [cultivarId]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!lastEvent) return;
        if (["cultivar", "cultivar_details", "sync"].includes(lastEvent.entity)) refetch();
    }, [lastEvent]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <CultivarDetailsContext.Provider value={{ details, isLoading, error, cultivarId, setCultivarId, refetch: () => refetch() }}>
            {children}
        </CultivarDetailsContext.Provider>
    );
}
