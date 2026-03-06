import { useState, useEffect, useCallback, type ReactNode } from "react";
import { getCultivars, countCultivars } from "@/api/cultivars";
import { useEvents } from "@/contexts/events";
import type { CultivarResponse, CultivarOptions } from "@/types";
import { getAllCultivars, saveCultivars, deleteAllCultivars } from "@/stores/cultivarStore";
import { CultivarsContext } from "@/contexts/cultivars";

export function CultivarsProvider({ children }: { children: ReactNode }) {
    const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
    const [cultivarsCount, setCultivarsCount] = useState<number>(0);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const { lastEvent } = useEvents();

    const cultivarOptions: CultivarOptions[] = cultivars.map(c => ({
        label: c.name,
        value: c.name.toString()
    }));

    const loadFromCache = useCallback(async () => {
        try {
            const cached = await getAllCultivars();
            if (cached.length > 0) {
                setCultivars(cached);
                setCultivarsCount(cached.length);
                setIsLoading(false);
            }
        } catch {
            // Cache miss is fine
        }
    }, []);

    const refetch = useCallback(async () => {
        try {
            const [data, count] = await Promise.all([getCultivars(), countCultivars()]);
            const result = data ?? [];
            setCultivars(result);
            setCultivarsCount(count ?? 0);
            await deleteAllCultivars();
            await saveCultivars(result);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadFromCache().then(refetch);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!lastEvent) return;
        if (lastEvent.entity === "sync" || lastEvent.entity === "cultivar") refetch();
    }, [lastEvent]); // eslint-disable-line react-hooks/exhaustive-deps

    return (
        <CultivarsContext.Provider value={{ cultivars, cultivarOptions, cultivarsCount, isLoading, error, refetch }}>
            {children}
        </CultivarsContext.Provider>
    );
}
