import { useEffect, useRef, type ReactNode } from "react";
import { getQueuedFeedback, removeQueuedFeedback, sendFeedback } from "@/features/feedback";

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
          } catch {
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
