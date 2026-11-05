import { useEffect, useState } from "react";
import type { CultivarDetailsResponse } from "@/features/cultivars";
import { getCachedDetailsByCultivarID } from "@/features/cultivars/storage";
import { useCultivars } from "./CultivarsContext";

/**
 * Lê direto do cache, não do slot único `details` do provider, que é da sheet aberta. Uma
 * sincronização troca a lista depois de reescrever o cache, então a lista mudar é a deixa.
 */
export function useCachedCultivarDetails(cultivarId: string | null | undefined): CultivarDetailsResponse | null {
    const { cultivars } = useCultivars();
    const [loaded, setLoaded] = useState<{ id: string; details: CultivarDetailsResponse | null } | null>(null);

    useEffect(() => {
        if (!cultivarId) return;
        let isMounted = true;
        getCachedDetailsByCultivarID(cultivarId)
            .then((details) => { if (isMounted) setLoaded({ id: cultivarId, details }); })
            .catch((err) => {
                console.warn("[useCachedCultivarDetails] Could not read the cached details:", err);
                if (isMounted) setLoaded({ id: cultivarId, details: null });
            });
        return () => { isMounted = false; };
    }, [cultivarId, cultivars]);

    // Os detalhes de outra cultivar não podem aparecer enquanto os desta são lidos.
    return cultivarId && loaded?.id === cultivarId ? loaded.details : null;
}
