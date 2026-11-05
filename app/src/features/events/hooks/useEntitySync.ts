import { useEffect, useRef } from "react";
// Importado pelo caminho, não pelo barrel da feature: o barrel puxa o EventsProvider, e
// um provider importando este hook de volta faria ciclo.
import { useEvents } from "../context/EventsContext";

// Longo o bastante para absorver alguém da equipe salvando linhas em sequência, curto o
// bastante para uma edição isolada ainda parecer ao vivo quando a execução final chega.
export const SYNC_COALESCE_MS = 800;

// Throttle com execução final: um refetch e uma regravação de cache por evento faziam uma
// edição em massa custar um de cada por linha em todo aparelho aberto.
export function useEntitySync(entities: readonly string[], onSync: () => void): void {
  const { lastEvent } = useEvents();

  // O callback captura estado do provider que muda a cada render; um capturado rodaria a
  // sincronização final contra uma marca de sessão velha.
  const onSyncRef = useRef(onSync);
  useEffect(() => {
    onSyncRef.current = onSync;
  });

  const lastRunAtRef = useRef(0);
  const trailingRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Uma string, para um chamador que passa um array literal novo a cada render não rodar
  // o effect de novo e ressincronizar num evento já tratado.
  const entityKey = entities.join(",");

  useEffect(() => {
    if (!lastEvent) return;
    if (!entityKey.split(",").includes(lastEvent.entity)) return;

    const sinceLastRun = Date.now() - lastRunAtRef.current;
    if (sinceLastRun >= SYNC_COALESCE_MS) {
      lastRunAtRef.current = Date.now();
      onSyncRef.current();
      return;
    }

    // Uma execução final por rajada: ela lê o que o servidor tem quando dispara, então os
    // eventos que ela representa não precisam de execução própria.
    if (trailingRef.current) return;
    trailingRef.current = setTimeout(() => {
      trailingRef.current = null;
      lastRunAtRef.current = Date.now();
      onSyncRef.current();
    }, SYNC_COALESCE_MS - sinceLastRun);
  }, [lastEvent, entityKey]);

  // Ligado ao mount de propósito: limpar no effect acima cancelaria a execução final toda
  // vez que um evento novo o rodasse.
  useEffect(
    () => () => {
      if (trailingRef.current) clearTimeout(trailingRef.current);
    },
    []
  );
}
