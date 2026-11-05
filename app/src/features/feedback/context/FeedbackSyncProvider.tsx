import { useEffect, useRef, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth";
import { getQueuedFeedback, removeQueuedFeedback, sendFeedback } from "@/features/feedback";

// 401/403 dizem respeito à sessão e 408/429 ao momento: o item pode passar depois, só o
// resto dos 4xx diz que nunca vai. Código vazio é corpo que a API não escreveu, não veredito.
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
      // Uma troca de marca no meio do envio não pode ser pulada: roda de novo ao fim desta passada.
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
          // Um item sem carimbo é anterior ao carimbo: a marca atual é a única dona que
          // resta para ele.
          if (item.sessionBrandId && item.sessionBrandId !== flushBrandId) continue;
          try {
            await sendFeedback({ category: item.category, message: item.message });
            await removeQueuedFeedback(item.id);
          } catch (err) {
            if (isPermanentRejection(err)) {
              // Deixado na fila, seria reenviado primeiro a cada flush e
              // travaria tudo o que vem atrás.
              console.warn("[FeedbackSyncProvider] Dropping feedback the server rejected:", err);
              try {
                await removeQueuedFeedback(item.id);
                continue;
              } catch (removeErr) {
                console.warn("[FeedbackSyncProvider] Could not remove the rejected feedback:", removeErr);
              }
            }
            // Provavelmente ainda offline (ou o servidor caiu): para de drenar e o próximo
            // evento "online" retoma de onde parou.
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
