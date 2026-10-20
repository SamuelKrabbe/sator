import { useEffect, useRef, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth";
import { sendNegotiation } from "../api/negotiations";
import { getQueuedNegotiations, pruneQueuedNegotiations, removeQueuedNegotiation } from "../storage/negotiationQueue";
import { subscribeNegotiationFlush } from "./flushSignal";

// 401/403 are about the session and 408/429 about the moment: the item itself may
// still go through later, so only the rest of the 4xx range means it never will.
// An empty code is a body the API did not write (a route it lacks yet, a proxy), not a verdict.
function isPermanentRejection(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.code !== "" &&
    err.status >= 400 &&
    err.status < 500 &&
    ![401, 403, 408, 429].includes(err.status)
  );
}

// Android fires "online" before the network carries traffic, so the drain it starts
// can fail with nothing left to retry it until the next launch.
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000];

export function NegotiationSyncProvider({ children }: { children: ReactNode }) {
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? "";
  const isFlushingRef = useRef(false);
  const rerunRef = useRef(false);
  const sessionBrandIdRef = useRef(sessionBrandId);

  useEffect(() => {
    sessionBrandIdRef.current = sessionBrandId;
  }, [sessionBrandId]);

  useEffect(() => {
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let retries = 0;
    let disposed = false;

    async function flush() {
      // A brand change mid-drain must not be skipped: rerun once this pass ends.
      if (isFlushingRef.current) {
        rerunRef.current = true;
        return;
      }
      isFlushingRef.current = true;
      clearTimeout(retryTimer);
      let failed = false;
      try {
        // Before the brand check: the 30-day limit holds for a device nobody is signed in on.
        try {
          await pruneQueuedNegotiations();
        } catch (err) {
          console.warn("[NegotiationSyncProvider] Could not prune the queue:", err);
        }
        const flushBrandId = sessionBrandIdRef.current;
        if (!flushBrandId) return;
        const queued = await getQueuedNegotiations();
        // Oldest first, so a stuck item cannot reorder the history.
        queued.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
        for (const item of queued) {
          if (sessionBrandIdRef.current !== flushBrandId) break;
          // The API credits a negotiation to the session that sends it, so another
          // brand's record waits for its own session.
          if (item.sessionBrandId !== flushBrandId) continue;
          try {
            await sendNegotiation(item.payload);
            await removeQueuedNegotiation(item.id);
          } catch (err) {
            if (isPermanentRejection(err)) {
              // Left in the queue it would be retried first on every flush and
              // starve everything behind it.
              console.warn("[NegotiationSyncProvider] Dropping a negotiation the server rejected:", err);
              try {
                await removeQueuedNegotiation(item.id);
                continue;
              } catch (removeErr) {
                console.warn("[NegotiationSyncProvider] Could not remove the rejected negotiation:", removeErr);
              }
            }
            // Likely still offline or the server is down: stop and retry from here later.
            failed = true;
            break;
          }
        }
      } catch (err) {
        console.warn("[NegotiationSyncProvider] Flush failed:", err);
      } finally {
        isFlushingRef.current = false;
        // A pass still in flight at unmount must not arm a timer nothing will clear.
        if (failed && !disposed) {
          retryTimer = setTimeout(() => void flush(), RETRY_DELAYS_MS[Math.min(retries, RETRY_DELAYS_MS.length - 1)]);
          retries += 1;
        } else {
          retries = 0;
        }
        if (rerunRef.current) {
          rerunRef.current = false;
          void flush();
        }
      }
    }

    const onVisible = () => {
      if (document.visibilityState === "visible") void flush();
    };

    void flush();
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onVisible);
    const unsubscribe = subscribeNegotiationFlush(() => void flush());
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribe();
    };
  }, [sessionBrandId]);

  return <>{children}</>;
}
