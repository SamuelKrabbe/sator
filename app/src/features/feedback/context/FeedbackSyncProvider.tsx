import { useEffect, useRef, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { getQueuedFeedback, removeQueuedFeedback, sendFeedback } from "@/features/feedback";

// 401/403 are about the session and 408/429 about the moment: the item itself may
// still go through later, so only the rest of the 4xx range means it never will.
function isPermanentRejection(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status >= 400 &&
    err.status < 500 &&
    ![401, 403, 408, 429].includes(err.status)
  );
}

export function FeedbackSyncProvider({ children }: { children: ReactNode }) {
  const isFlushingRef = useRef(false);

  useEffect(() => {
    async function flush() {
      if (isFlushingRef.current) return;
      isFlushingRef.current = true;
      try {
        const queued = await getQueuedFeedback();
        for (const item of queued) {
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
      }
    }

    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, []);

  return <>{children}</>;
}
