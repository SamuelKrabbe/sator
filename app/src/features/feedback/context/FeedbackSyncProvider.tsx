import { useEffect, useRef, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth";
import { getQueuedFeedback, removeQueuedFeedback, sendFeedback } from "@/features/feedback";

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

export function FeedbackSyncProvider({ children }: { children: ReactNode }) {
  const { brand } = useAuth();
  const sessionBrandId = brand?.id ?? "";
  const isFlushingRef = useRef(false);
  const rerunRef = useRef(false);
  const sessionBrandIdRef = useRef(sessionBrandId);

  useEffect(() => {
    sessionBrandIdRef.current = sessionBrandId;
  }, [sessionBrandId]);

  useEffect(() => {
    async function flush() {
      // A brand change mid-drain must not be skipped: rerun once this pass ends.
      if (isFlushingRef.current) {
        rerunRef.current = true;
        return;
      }
      const flushBrandId = sessionBrandIdRef.current;
      if (!flushBrandId) return;
      isFlushingRef.current = true;
      try {
        const queued = await getQueuedFeedback();
        for (const item of queued) {
          if (sessionBrandIdRef.current !== flushBrandId) break;
          // An unstamped item predates the stamp: the current brand is the only
          // owner left to give it.
          if (item.sessionBrandId && item.sessionBrandId !== flushBrandId) continue;
          try {
            await sendFeedback({ category: item.category, message: item.message });
            await removeQueuedFeedback(item.id);
          } catch (err) {
            if (isPermanentRejection(err)) {
              // Left in the queue it would be retried first on every flush and
              // starve everything behind it.
              console.warn("[FeedbackSyncProvider] Dropping feedback the server rejected:", err);
              try {
                await removeQueuedFeedback(item.id);
                continue;
              } catch (removeErr) {
                console.warn("[FeedbackSyncProvider] Could not remove the rejected feedback:", removeErr);
              }
            }
            // Likely still offline (or the server is down) - stop draining
            // and let the next "online" event retry from where we left off.
            break;
          }
        }
      } finally {
        isFlushingRef.current = false;
        if (rerunRef.current) {
          rerunRef.current = false;
          void flush();
        }
      }
    }

    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, [sessionBrandId]);

  return <>{children}</>;
}
