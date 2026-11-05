import { useState, useEffect, useCallback, useMemo, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { useAuth } from "@/features/auth";
import { useLanguage } from "@/i18n";
import { servedAt, stampSync } from "@/lib/syncStamps";
import {
  type CultivarResponse,
  type CultivarOptions,
  type CultivarGroup,
  type CultivarDetailsResponse,
  getCultivars,
  getCultivarsWithDetails,
  getAllCultivars,
  saveCultivars,
  getCultivarDetailsByCultivarID,
  getCachedDetailsByCultivarID,
  saveCultivarDetails,
  replaceCultivarCache,
  CultivarsContext
} from "@/features/cultivars";
import { buildCultivarGroups } from "./cultivarGroups";

export function CultivarsProvider({ children }: { children: ReactNode }) {
    const [cultivars, setCultivars] = useState<CultivarResponse[]>([]);
    const [cultivarsCount, setCultivarsCount] = useState<number>(0);

    const [cultivarId, setCultivarIdState] = useState<string | null>(null);
    const [details, setDetails] = useState<CultivarDetailsResponse | null>(null);

    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<Error | string | null>(null);
    // Este provider monta acima do router, então sem a guarda no efeito de bootstrap
    // abaixo sua primeira execução acontece em /sign-in e leva 401.
    const { brand } = useAuth();
    const sessionBrandId = brand?.id ?? "";
    const { t } = useLanguage();

    const cultivarOptions: CultivarOptions[] = useMemo(
        () => cultivars.map(c => ({ label: c.name, value: c.name.toString() })),
        [cultivars]
    );

    const cultivarGroups: CultivarGroup[] = useMemo(
        () => buildCultivarGroups(cultivars, t('calculator.cultivarGroupOther')),
        [cultivars, t]
    );

    const syncDomainToIndexedDB = useCallback(async () => {
        try {
            let fetchedAt = Date.now();
            const detailedList = await getCultivarsWithDetails((res) => { fetchedAt = servedAt(res); });

            const cultivarsToCache: CultivarResponse[] = [];
            const detailsToCache: CultivarDetailsResponse[] = [];
            for (const item of detailedList) {
                const { details, ...baseCultivar } = item;
                cultivarsToCache.push(baseCultivar);
                if (details) detailsToCache.push(details);
            }

            await replaceCultivarCache(cultivarsToCache, detailsToCache);
            stampSync("cultivars", sessionBrandId, fetchedAt);
        } catch (err) {
            console.error("[CultivarsProvider] Background sync failed:", err);
        }
    }, [sessionBrandId]);

    const loadCultivarsFromCache = useCallback(async () => {
        try {
            const cached = await getAllCultivars();
            if (cached.length > 0) {
                setCultivars(cached);
                setCultivarsCount(cached.length);
            } else {
                let fetchedAt = Date.now();
                const data = await getCultivars((res) => { fetchedAt = servedAt(res); });
                const result = data ?? [];
                setCultivars(result);
                setCultivarsCount(result.length);
                // O cache estava vazio, então não há o que limpar; um clear aqui só poderia apagar
                // um replace que fez commit no meio, fora da transação dele.
                if (result.length > 0) {
                    await saveCultivars(result);
                    stampSync("cultivars", sessionBrandId, fetchedAt);
                }
            }
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err : new Error(String(err)));
        } finally {
            setIsLoading(false);
        }
    }, [sessionBrandId]);

    const setCultivarId = useCallback((id: string | null) => {
        setCultivarIdState(id);
        if (!id) setDetails(null);
    }, []);

    useEffect(() => {
        // Sem marca ainda não há sessão: toda chamada abaixo levaria 401, e o efeito
        // roda de novo sozinho assim que a marca chega.
        if (!sessionBrandId) return;

        let isMounted = true;

        const bootstrap = async () => {
            await loadCultivarsFromCache();
            await syncDomainToIndexedDB();
            
            if (isMounted) {
                const updatedCultivars = await getAllCultivars();
                setCultivars(updatedCultivars);
                setCultivarsCount(updatedCultivars.length);
            }
        };

        void bootstrap();
        return () => { isMounted = false; };
    }, [sessionBrandId, loadCultivarsFromCache, syncDomainToIndexedDB]);

    useEffect(() => {
        if (!cultivarId) return;

        let isMounted = true;
        // Os detalhes da cultivar anterior não podem ficar sob a nova enquanto ela carrega.
        setDetails(null);
        setError(null);
        setIsLoading(true);

        void (async () => {
            try {
                const cachedData = await getCachedDetailsByCultivarID(cultivarId);
                if (!isMounted) return;
                if (cachedData) {
                    setDetails(cachedData);
                    return;
                }
                const data = await getCultivarDetailsByCultivarID(cultivarId);
                if (!isMounted) return;
                setDetails(data);
                if (data?.id) {
                    try {
                        await saveCultivarDetails(data);
                    } catch (err) {
                        console.warn("[CultivarsProvider] Could not cache the cultivar details:", err);
                    }
                }
            } catch (err) {
                if (isMounted) setError(err instanceof Error ? err : new Error(String(err)));
            } finally {
                if (isMounted) setIsLoading(false);
            }
        })();

        return () => { isMounted = false; };
    }, [cultivarId]);

    useEntitySync(SSE_ENTITIES.cultivars, () => {
        void (async () => {
            await syncDomainToIndexedDB();

            const updatedCultivars = await getAllCultivars();
            setCultivars(updatedCultivars);
            setCultivarsCount(updatedCultivars.length);

            if (cultivarId) {
                const updatedDetail = await getCachedDetailsByCultivarID(cultivarId);
                setDetails(updatedDetail);
            }
        })();
    });

    const handleRefetch = useCallback(async () => {
        setIsLoading(true);
        await syncDomainToIndexedDB();
        await loadCultivarsFromCache();
    }, [syncDomainToIndexedDB, loadCultivarsFromCache]);

    // Sem isto todo consumidor re-renderiza a cada render do provider, mesmo quando a
    // fatia que ele lê não mudou.
    const value = useMemo(
        () => ({
            cultivars,
            cultivarOptions,
            cultivarGroups,
            cultivarsCount,
            details,
            cultivarId,
            setCultivarId,
            isLoading,
            error,
            refetch: handleRefetch,
        }),
        [cultivars, cultivarOptions, cultivarGroups, cultivarsCount, details, cultivarId, setCultivarId, isLoading, error, handleRefetch]
    );

    return (
        <CultivarsContext.Provider value={value}>
            {children}
        </CultivarsContext.Provider>
    );
}
