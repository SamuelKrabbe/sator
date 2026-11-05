import { useEffect, useRef, type ReactNode } from "react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth";
import { sendNegotiation } from "../api/negotiations";
import { getQueuedNegotiations, pruneQueuedNegotiations, removeQueuedNegotiation } from "../storage/negotiationQueue";
import { subscribeNegotiationFlush } from "./flushSignal";

// 401/403 são da sessão e 408/429 do momento: o item ainda pode passar; só o resto dos 4xx
// é definitivo. Código vazio é corpo que a API não escreveu (rota que falta, proxy), não veredito.
function isPermanentRejection(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.code !== "" &&
    err.status >= 400 &&
    err.status < 500 &&
    ![401, 403, 408, 429].includes(err.status)
  );
}

// O Android dispara "online" antes de a rede trafegar, então o drain que isso inicia
// pode falhar sem nada que o repita até o próximo launch.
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
      // Troca de marca no meio do drain não pode se perder: roda de novo ao fim desta passada.
      if (isFlushingRef.current) {
        rerunRef.current = true;
        return;
      }
      isFlushingRef.current = true;
      clearTimeout(retryTimer);
      let failed = false;
      try {
        // Antes da checagem de marca: o limite de 30 dias vale até num aparelho sem ninguém logado.
        try {
          await pruneQueuedNegotiations();
        } catch (err) {
          console.warn("[NegotiationSyncProvider] Could not prune the queue:", err);
        }
        const flushBrandId = sessionBrandIdRef.current;
        if (!flushBrandId) return;
        const queued = await getQueuedNegotiations();
        // Mais antigo primeiro, para um item travado não reordenar o histórico.
        queued.sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
        for (const item of queued) {
          if (sessionBrandIdRef.current !== flushBrandId) break;
          // A API credita a negociação à sessão que a envia, então o registro de outra marca
          // espera a sessão dela.
          if (item.sessionBrandId !== flushBrandId) continue;
          try {
            await sendNegotiation(item.payload);
            await removeQueuedNegotiation(item.id);
          } catch (err) {
            if (isPermanentRejection(err)) {
              // Na fila, seria repetido primeiro a cada flush e travaria tudo atrás dele.
              console.warn("[NegotiationSyncProvider] Dropping a negotiation the server rejected:", err);
              try {
                await removeQueuedNegotiation(item.id);
                continue;
              } catch (removeErr) {
                console.warn("[NegotiationSyncProvider] Could not remove the rejected negotiation:", removeErr);
              }
            }
            // Provavelmente ainda offline ou servidor fora: para e retoma daqui depois.
            failed = true;
            break;
          }
        }
      } catch (err) {
        console.warn("[NegotiationSyncProvider] Flush failed:", err);
      } finally {
        isFlushingRef.current = false;
        // Uma passada ainda em andamento no unmount não pode armar um timer que ninguém limpa.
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
