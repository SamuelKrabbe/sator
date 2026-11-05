import { createContext, useContext } from "react";
import type { SessionEndReason, SSEEvent } from "@/features/events";

interface EventsContextValue {
  lastEvent: SSEEvent | null;
  error: Error | null;
  // Incrementado quando o servidor encerra esta sessão. Contador, não booleano: uma segunda
  // revogação após novo login precisa ser distinguível da primeira.
  revokedAt: number;
  // O motivo, para o banner de login. Opcional: o contexto estático de um teste pode omiti-lo.
  revokeReason?: SessionEndReason;
  // Incrementado quando o servidor avisa que os dados desta sessão mudaram. Contador pelo
  // mesmo motivo de revokedAt: o segundo sinal não pode parecer nenhum.
  refreshAt: number;
  // O id da marca logada, ou null: o stream se autentica como quem tinha o cookie
  // ao abrir, então precisa seguir a sessão em vez de sobreviver a ela.
  bindSession: (sessionKey: string | null) => void;
}

export const EventsContext = createContext<EventsContextValue>({
  lastEvent: null,
  error: null,
  revokedAt: 0,
  refreshAt: 0,
  bindSession: () => {},
});
export const useEvents = () => useContext(EventsContext);
