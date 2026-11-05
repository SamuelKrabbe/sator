import { type ReactNode, useState, useEffect  } from "react";
import { type SSEEvent, EventsContext } from "@/features/events";
import { useAuth } from "@/features/auth";
// Por caminho, não pelo barrel de auth: ele puxa o AuthProvider, que importa este módulo de volta.
import { refreshSession } from "@/features/auth/api/auth";
import { apiURL } from "@/lib/api";

const API_URL = apiURL("");

const RETRY_BASE_MS = 3000;
const RETRY_MAX_MS = 60000;

export function EventsProvider({ children }: { children: ReactNode }) {
    const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
    const [error, setError] = useState<Error | null>(null);

    const { isAuthenticated, isLoading: authLoading } = useAuth();

    useEffect(() => {
        if (authLoading || !isAuthenticated) return;

        let es: EventSource | null = null;
        let cancelled = false;
        let attempts = 0;
        let retryTimeout: ReturnType<typeof setTimeout> | null = null;

        function retryLater() {
            const delay = Math.min(RETRY_BASE_MS * 2 ** attempts, RETRY_MAX_MS);
            attempts += 1;
            retryTimeout = setTimeout(connect, delay);
        }

        async function connect() {
            if (cancelled) return;

            try {
                // Um stream que morreu por cookie de acesso expirado continua morto:
                // o EventSource não envia header nem renova o cookie sozinho.
                if (attempts > 0) await refreshSession();
                if (cancelled) return;

                es = new EventSource(`${API_URL}/events`, {
                    withCredentials: true,
                });

                es.onopen = () => {
                    attempts = 0;
                    setError(null);
                };

                es.onmessage = (e) => {
                    try {
                        const parsed = JSON.parse(e.data);
                        if (!parsed?.id) return;
                        
                        // Só o evento mais recente importa para a UI reagir.
                        setLastEvent(parsed as SSEEvent);
                    } catch (err) {
                        console.error("[EventsProvider] Failed to process event:", err);
                    }
                };

                es.onerror = () => {
                    es?.close();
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

        void connect();

        return () => {
            cancelled = true;
            if (retryTimeout) clearTimeout(retryTimeout);
            es?.close();
        };
    }, [isAuthenticated, authLoading]);

    return (
        <EventsContext.Provider value={{ lastEvent, error }}>
            {children}
        </EventsContext.Provider>
    );
}
