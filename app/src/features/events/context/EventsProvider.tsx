import { useState, useEffect, useRef, type ReactNode } from "react";
import { 
  type SSEEvent,
  saveLastEvent, 
  getLastEventID, 
  EventsContext 
} from "@/features/events";
import { apiURL } from "@/lib/api";

const API_URL = apiURL("");

export function EventsProvider({ children }: { children: ReactNode }) {
    const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
    const [error, setError] = useState<Error | null>(null);
    const [revokedAt, setRevokedAt] = useState(0);
    const [refreshAt, setRefreshAt] = useState(0);

    const esRef = useRef<EventSource | null>(null);
    const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelledRef = useRef(false);

    useEffect(() => {
        cancelledRef.current = false;

        async function connect() {
            if (cancelledRef.current) return;

            if (esRef.current) {
                esRef.current.close();
                esRef.current = null;
            }
            if (retryTimeoutRef.current) {
                clearTimeout(retryTimeoutRef.current);
                retryTimeoutRef.current = null;
            }

            setError(null);

            try {
                const lastID = await getLastEventID();
                if (cancelledRef.current) return;

                const url = new URL(`${API_URL}/events`);
                if (lastID !== null) url.searchParams.set("lastEventID", String(lastID));

                const es = new EventSource(url.toString(), { withCredentials: true });
                esRef.current = es;

                es.onmessage = async (e) => {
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

                // A named frame, carried outside the numbered stream: this is not a
                // change to catch up on, it is an order to stop.
                es.addEventListener("session_revoked", () => {
                    setRevokedAt(Date.now());
                });

                // Not a change to catch up on either: an order to refetch this
                // session's own brand and the standards resolved under it.
                es.addEventListener("session_refresh", () => {
                    setRefreshAt(Date.now());
                });

                es.onerror = () => {
                    es.close();
                    esRef.current = null;
                    if (!cancelledRef.current) {
                        setError(new Error("Conexão com o servidor perdida. Reconectando…"));
                        retryTimeoutRef.current = setTimeout(connect, 3000);
                    }
                };
            } catch (err) {
                if (!cancelledRef.current) {
                    setError(err instanceof Error ? err : new Error(String(err)));
                    retryTimeoutRef.current = setTimeout(connect, 3000);
                }
            }
        }

        const handleOnline = () => {
            if (retryTimeoutRef.current) {
                clearTimeout(retryTimeoutRef.current);
                retryTimeoutRef.current = null;
            }
            connect();
        };

        window.addEventListener("online", handleOnline);
        connect();

        return () => {
            cancelledRef.current = true;
            window.removeEventListener("online", handleOnline);
            if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
            esRef.current?.close();
            esRef.current = null;
        };
    }, []);

    return (
        <EventsContext.Provider value={{ lastEvent, error, revokedAt, refreshAt }}>
            {children}
        </EventsContext.Provider>
    );
}
