import { useState, useEffect, useLayoutEffect, useCallback, useRef, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync, useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import { servedAt, stampSync } from "@/lib/syncStamps";
import { getStandards } from "../api";
import { getBrsStandards, getCachedBrsStandards } from "../brsApi";
import { getAllStandards, replaceAllStandards } from "../storage";
import type { StandardWithPms } from "../types";
import { StandardsContext } from "./StandardsContext";

/**
 * Um bootstrap e um listener SSE para o app inteiro, e a lista BRS fica quente
 * antes de qualquer cultivar ser selecionada.
 */
export function StandardsProvider({ children }: { children: ReactNode }) {
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? "";
  // Marca licenciada resolve para si mesma no servidor, então os padrões dela são os BRS:
  // buscá-los de novo é uma ida e volta por linhas idênticas.
  const canSellBrs = brand?.can_sell_brs === true;
  const { refreshAt } = useEvents();

  const [standards, setStandards] = useState<StandardWithPms[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | string | null>(null);

  const [brsStandards, setBrsStandards] = useState<StandardWithPms[]>([]);
  const [brsStandardsLoading, setBrsStandardsLoading] = useState(false);
  const [brsStandardsError, setBrsStandardsError] = useState<Error | string | null>(null);

  // Reset durante o render, não num effect: um effect commitaria um frame com os padrões
  // da marca anterior sob a nova sessão.
  const [loadedBrandId, setLoadedBrandId] = useState(sessionBrandId);
  if (loadedBrandId !== sessionBrandId) {
    setLoadedBrandId(sessionBrandId);
    setStandards([]);
    setIsLoading(true);
    setError(null);
    setBrsStandards([]);
    setBrsStandardsError(null);
  }

  // Um fetch pode sobreviver à sua sessão e sobrescrever as linhas da próxima marca, então
  // cada job captura sua marca e consulta isto após cada await.
  const currentBrandRef = useRef(sessionBrandId);
  // Layout, não passivo: um fetch que resolve entre o commit e um effect passivo ainda
  // leria a marca antiga.
  useLayoutEffect(() => {
    currentBrandRef.current = sessionBrandId;
  }, [sessionBrandId]);

  // Carimba cada linha com a marca da sessão e expõe um sync que falhou via error, para
  // quem chama não lê-lo como um sync vazio bem-sucedido.
  const syncStandardsToIndexedDB = useCallback(async () => {
    try {
      let fetchedAt = Date.now();
      const data = await getStandards((res) => { fetchedAt = servedAt(res); });
      if (currentBrandRef.current !== sessionBrandId) return;
      await replaceAllStandards(data, sessionBrandId);
      if (currentBrandRef.current !== sessionBrandId) return;
      stampSync("standards", sessionBrandId, fetchedAt);
      setError(null);
    } catch (err) {
      console.error("[StandardsProvider] Background sync failed:", err);
      if (currentBrandRef.current !== sessionBrandId) return;
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [sessionBrandId]);

  // Informa o cache hit para quem chama pular um sync em background que bateria no
  // mesmo endpoint duas vezes.
  const loadStandardsFromCache = useCallback(async (): Promise<boolean> => {
    try {
      const cached = await getAllStandards(sessionBrandId);
      if (currentBrandRef.current !== sessionBrandId) return true;
      if (cached.length > 0) {
        setStandards(cached);
        return true;
      }
      let fetchedAt = Date.now();
      const data = await getStandards((res) => { fetchedAt = servedAt(res); });
      if (currentBrandRef.current !== sessionBrandId) return true;
      const result = data ?? [];
      setStandards(result);
      if (result.length > 0) {
        await replaceAllStandards(result, sessionBrandId);
      }
      // Carimbado mesmo quando a marca não tem padrões para guardar.
      stampSync("standards", sessionBrandId, fetchedAt);
      return false;
    } catch (err) {
      if (currentBrandRef.current === sessionBrandId) {
        setError(err instanceof Error ? err : new Error(String(err)));
      }
      // Load que falha conta como cache hit para quem chama ainda sincronizar: é o caminho
      // com mais chance de recuperar.
      return true;
    } finally {
      if (currentBrandRef.current === sessionBrandId) setIsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    // Como no CultivarsProvider: sem marca não há sessão, e toda chamada do bootstrap
    // daria 401. O effect roda de novo quando a marca chega.
    if (!sessionBrandId) return;

    let isMounted = true;

    const bootstrap = async () => {
      const servedFromCache = await loadStandardsFromCache();
      if (!isMounted) return;
      if (servedFromCache) await syncStandardsToIndexedDB();

      if (isMounted) {
        const updatedStandards = await getAllStandards(sessionBrandId);
        if (isMounted) setStandards(updatedStandards);
      }
    };

    void bootstrap();
    return () => { isMounted = false; };
  }, [loadStandardsFromCache, syncStandardsToIndexedDB, sessionBrandId]);

  useEntitySync(SSE_ENTITIES.standards, () => {
    void (async () => {
      await syncStandardsToIndexedDB();

      const updatedStandards = await getAllStandards(sessionBrandId);
      if (currentBrandRef.current !== sessionBrandId) return;
      setStandards(updatedStandards);
    })();
  });

  const refetch = useCallback(async () => {
    setIsLoading(true);
    await syncStandardsToIndexedDB();
    await loadStandardsFromCache();
  }, [syncStandardsToIndexedDB, loadStandardsFromCache]);

  const syncBrsStandards = useCallback(async () => {
    const isCurrent = () => currentBrandRef.current === sessionBrandId;
    setBrsStandardsLoading(true);
    try {
      const data = await getBrsStandards(sessionBrandId, isCurrent);
      if (!isCurrent()) return;
      setBrsStandards(data);
      setBrsStandardsError(null);
    } catch (err) {
      // Fica com o que o cache deu: um sync offline não pode virar lista vazia, que parece
      // uma marca sem padrões.
      console.error("[StandardsProvider] BRS standards sync failed:", err);
      if (!isCurrent()) return;
      setBrsStandardsError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      if (isCurrent()) setBrsStandardsLoading(false);
    }
  }, [sessionBrandId]);

  useEffect(() => {
    if (!sessionBrandId || canSellBrs) return;

    let isMounted = true;

    void (async () => {
      const cached = await getCachedBrsStandards(sessionBrandId);
      if (!isMounted) return;
      if (cached.length > 0) setBrsStandards(cached);
      await syncBrsStandards();
    })();

    return () => { isMounted = false; };
  }, [sessionBrandId, canSellBrs, syncBrsStandards, refreshAt]);

  useEntitySync(SSE_ENTITIES.standards, () => {
    if (canSellBrs) return;
    void syncBrsStandards();
  });

  return (
    <StandardsContext.Provider
      value={{
        standards,
        isLoading,
        error,
        refetch,
        brsStandards,
        brsStandardsLoading,
        brsStandardsError,
      }}
    >
      {children}
    </StandardsContext.Provider>
  );
}
