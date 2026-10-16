import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { getFooterEntries } from "../api";
import { getAllFooterEntries, replaceFooterEntries } from "../storage";
import type { FooterEntry } from "../types";
import { FooterEntriesContext } from "./FooterEntriesContext";

// Null when the list could not be fetched; offline is the common case, and the
// cached list then stays on screen.
async function fetchAndCache(): Promise<FooterEntry[] | null> {
  let fresh: FooterEntry[];
  try {
    fresh = await getFooterEntries();
  } catch (err) {
    console.warn("[entries] Could not fetch the entries:", err);
    return null;
  }
  try {
    await replaceFooterEntries(fresh);
  } catch (err) {
    console.warn("[entries] Could not cache the entries:", err);
  }
  return fresh;
}

// Mounted inside the signed-in layout, so it never bootstraps without a session.
export function FooterEntriesProvider({ children }: { children: ReactNode }) {
  const [entries, setFooterEntries] = useState<FooterEntry[] | null>(null);
  // Only the latest sync may land: an SSE burst can finish out of order.
  const requestRef = useRef(0);

  const sync = useCallback(() => {
    const request = ++requestRef.current;
    void fetchAndCache().then((fresh) => {
      if (fresh && request === requestRef.current) setFooterEntries(fresh);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getAllFooterEntries()
      .catch((err) => {
        console.warn("[entries] Could not read the cached entries:", err);
        return [];
      })
      // A fetch that already landed is newer than the cache.
      .then((cached) => { if (!cancelled) setFooterEntries((current) => current ?? cached); });
    sync();
    return () => {
      cancelled = true;
      requestRef.current += 1;
    };
  }, [sync]);

  useEntitySync(SSE_ENTITIES.footerEntries, sync);

  return <FooterEntriesContext.Provider value={{ entries }}>{children}</FooterEntriesContext.Provider>;
}
