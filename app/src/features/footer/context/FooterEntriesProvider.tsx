import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { getFooterEntries } from "../api";
import { getAllFooterEntries, replaceFooterEntries } from "../storage";
import type { FooterEntry } from "../types";
import { FooterEntriesContext } from "./FooterEntriesContext";

// Null quando a lista não pôde ser buscada; offline é o caso comum, e a lista em
// cache continua na tela.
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

/** Montado dentro do layout autenticado, então nunca inicializa sem sessão. */
export function FooterEntriesProvider({ children }: { children: ReactNode }) {
  const [entries, setFooterEntries] = useState<FooterEntry[] | null>(null);
  // Só a sincronização mais recente pode aplicar: uma rajada de SSE pode terminar fora de ordem.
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
      // Um fetch que já chegou é mais novo que o cache.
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
