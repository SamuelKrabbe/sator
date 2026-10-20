import { useEffect, useState } from "react";
import type { CultivarDetailsResponse } from "@/features/cultivars";
import { getCachedDetailsByCultivarID } from "@/features/cultivars/storage";
import { useCultivars } from "./CultivarsContext";

// Read straight from the cache, not through the provider's single `details` slot, which
// belongs to whichever sheet is open. A sync replaces the list after rewriting the cache,
// so the list changing is the cue to read again.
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

    // Another cultivar's details must not show while this one's are read.
    return cultivarId && loaded?.id === cultivarId ? loaded.details : null;
}
