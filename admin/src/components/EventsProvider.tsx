import { useState, useEffect, type ReactNode } from "react";
import { EventsContext } from "@/contexts/events";
import { type SSEEvent } from "@/types";
import { useAuth } from "@/contexts/auth";
import { apiURL } from "@/api/config";

const API_URL = apiURL("");

export function EventsProvider({ children }: { children: ReactNode }) {
    const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
    const [error, setError] = useState<Error | null>(null);

    const { isAuthenticated, isLoading: authLoading } = useAuth();

    useEffect(() => {
        if (authLoading || !isAuthenticated) return;

        let es: EventSource | null = null;
        let cancelled = false;

        function connect() {
            if (cancelled) return;

            try {
                es = new EventSource(`${API_URL}/events`, {
                    withCredentials: true,
                });

                es.onopen = () => setError(null);

                es.onmessage = (e) => {
                    try {
                        const parsed = JSON.parse(e.data);
                        if (!parsed?.id) return;
                        
                        // We only care about the most recent ping to trigger UI reactions
                        setLastEvent(parsed as SSEEvent);
                    } catch (err) {
                        console.error("[EventsProvider] Failed to process event:", err);
                    }
                };

                es.onerror = () => {
                    es?.close();
                    if (!cancelled) {
                        setError(new Error("Conexão com o servidor perdida. Reconectando…"));
                        setTimeout(connect, 3000);
                    }
                };
            } catch (err) {
                if (!cancelled) {
                    setError(err instanceof Error ? err : new Error(String(err)));
                    setTimeout(connect, 3000);
                }
            }
        }

        connect();

        return () => {
            cancelled = true;
            es?.close();
        };
    }, [isAuthenticated, authLoading]);

    return (
        <EventsContext.Provider value={{ lastEvent, error }}>
            {children}
        </EventsContext.Provider>
    );
}
