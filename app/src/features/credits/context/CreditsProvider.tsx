import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { getCredits } from "../api";
import { getAllCredits, replaceCredits } from "../storage";
import type { Credit } from "../types";
import { CreditsContext } from "./CreditsContext";

// Null when the list could not be fetched; offline is the common case, and the
// cached list then stays on screen.
async function fetchAndCache(): Promise<Credit[] | null> {
  let fresh: Credit[];
  try {
    fresh = await getCredits();
  } catch (err) {
    console.warn("[credits] Could not fetch the credits:", err);
    return null;
  }
  try {
    await replaceCredits(fresh);
  } catch (err) {
    console.warn("[credits] Could not cache the credits:", err);
  }
  return fresh;
}

// Mounted inside the signed-in layout, so it never bootstraps without a session.
export function CreditsProvider({ children }: { children: ReactNode }) {
  const [credits, setCredits] = useState<Credit[] | null>(null);
  // Only the latest sync may land: an SSE burst can finish out of order.
  const requestRef = useRef(0);

  const sync = useCallback(() => {
    const request = ++requestRef.current;
    void fetchAndCache().then((fresh) => {
      if (fresh && request === requestRef.current) setCredits(fresh);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getAllCredits()
      .catch((err) => {
        console.warn("[credits] Could not read the cached credits:", err);
        return [];
      })
      // A fetch that already landed is newer than the cache.
      .then((cached) => { if (!cancelled) setCredits((current) => current ?? cached); });
    sync();
    return () => {
      cancelled = true;
      requestRef.current += 1;
    };
  }, [sync]);

  useEntitySync(SSE_ENTITIES.credits, sync);

  return <CreditsContext.Provider value={{ credits }}>{children}</CreditsContext.Provider>;
}
