import { useState, useEffect, type ReactNode } from "react";
import { 
  type SessionEndReason,
  type SSEEvent,
  saveLastEvent, 
  getLastEventID, 
  EventsContext 
} from "@/features/events";
// Importado por caminho, não pelo barrel de auth: esse barrel puxa o AuthProvider,
// que importa este módulo de volta.
import { refreshSession } from "@/features/auth/api/auth";
import { apiURL } from "@/lib/api";

const API_URL = apiURL("");

// Tudo que não for desativação conta como a equipe encerrando a sessão, que é também
// o que uma API anterior ao motivo quer dizer com o frame vazio.
function revokeReasonOf(data: unknown): SessionEndReason {
    try {
        const parsed = typeof data === "string" ? JSON.parse(data) : null;
        return parsed?.reason === "partner_inactive" ? "partner_inactive" : "sessions_revoked";
    } catch (err) {
        console.error("[EventsProvider] Unreadable session_revoked frame:", err);
        return "sessions_revoked";
    }
}

const RETRY_BASE_MS = 3000;
const RETRY_MAX_MS = 60000;

export function EventsProvider({ children }: { children: ReactNode }) {
    const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const [revokedAt, setRevokedAt] = useState(0);
    const [revokeReason, setRevokeReason] = useState<SessionEndReason>("sessions_revoked");
    const [refreshAt, setRefreshAt] = useState(0);
    const [sessionKey, bindSession] = useState<string | null>(null);

    useEffect(() => {
        if (sessionKey === null) return;

        // Por execução, não refs: um connect ainda aguardando pela marca anterior precisa ver
        // a própria execução cancelada, não a flag nova da execução seguinte.
        let cancelled = false;
        let es: EventSource | null = null;
        let retryTimeout: ReturnType<typeof setTimeout> | null = null;
        let attempts = 0;

        function retryLater() {
            const delay = Math.min(RETRY_BASE_MS * 2 ** attempts, RETRY_MAX_MS);
            attempts += 1;
            retryTimeout = setTimeout(connect, delay);
        }

        async function connect() {
            if (cancelled) return;

            if (es) {
                es.close();
                es = null;
            }
            if (retryTimeout) {
                clearTimeout(retryTimeout);
                retryTimeout = null;
            }

            // O erro não é limpo aqui: só o onopen prova que a conexão voltou, e limpar a cada
            // tentativa faz o useOffline esconder o ícone e reiniciar a espera.
            try {
                // Um stream que morreu por cookie de acesso expirado continua morto:
                // o EventSource não envia header nem consegue renová-lo.
                if (attempts > 0) await refreshSession();
                if (cancelled) return;

                const lastID = await getLastEventID();
                if (cancelled) return;

                const url = new URL(`${API_URL}/events`);
                if (lastID !== null) url.searchParams.set("lastEventID", String(lastID));

                const source = new EventSource(url.toString(), { withCredentials: true });
                es = source;

                source.onopen = () => {
                    attempts = 0;
                    setError(null);
                };

                source.onmessage = async (e) => {
                    try {
                        const parsed = JSON.parse(e.data);
                        if (!parsed?.id) return;
                        const event = parsed as SSEEvent;

                        await saveLastEvent(event);
                        setLastEvent(event);
                    } catch (err) {
                        console.error("[EventsProvider] Failed to process event:", err);
                    }
                };

                // Um frame nomeado, fora do stream numerado: não é uma mudança a recuperar,
                // é uma ordem para parar.
                source.addEventListener("session_revoked", (e) => {
                    setRevokeReason(revokeReasonOf(e.data));
                    setRevokedAt(Date.now());
                });

                // Também não é uma mudança a recuperar: é uma ordem para buscar de novo a marca
                // desta sessão e os standards resolvidos sob ela.
                source.addEventListener("session_refresh", () => {
                    setRefreshAt(Date.now());
                });

                source.onerror = () => {
                    source.close();
                    if (es === source) es = null;
                    if (!cancelled) {
                        setError(new Error("Conexão com o servidor perdida. Reconectando…"));
                        retryLater();
                    }
                };
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err : new Error(String(err)));
                    retryLater();
                }
            }
        }

        const handleOnline = () => {
            if (retryTimeout) {
                clearTimeout(retryTimeout);
                retryTimeout = null;
            }
            // A espera era pela rede, não por um servidor que segue recusando: um aparelho
            // que acabou de voltar não deve passar por um backoff longo.
            attempts = Math.min(attempts, 1);
            connect();
        };

        window.addEventListener("online", handleOnline);
        connect();

        return () => {
            cancelled = true;
            window.removeEventListener("online", handleOnline);
            if (retryTimeout) clearTimeout(retryTimeout);
            es?.close();
            es = null;
        };
    }, [sessionKey]);

    return (
        <EventsContext.Provider value={{ lastEvent, error, revokedAt, revokeReason, refreshAt, bindSession }}>
            {children}
        </EventsContext.Provider>
    );
}
