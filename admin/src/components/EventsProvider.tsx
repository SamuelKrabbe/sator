import { useState, useEffect, useRef, type ReactNode } from "react";
import { saveEvent, getLastEventID, getAllEvents } from "@/stores/eventStore";
import { EventsContext } from "@/contexts/events";
import { type SSEEvent } from "@/types";
import { useAuth } from "@/contexts/auth";
import { apiURL } from "@/api/config";

const API_URL = apiURL("");

export function EventsProvider({ children }: { children: ReactNode }) {
    const [events, setEvents] = useState<SSEEvent[]>([]);
    const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const { isAuthenticated, isLoading: authLoading } = useAuth();
    const eventIDsRef = useRef<Set<number>>(new Set());

    // Load persisted events from IndexedDB on mount
    useEffect(() => {
        getAllEvents()
            .then((stored) => {
                const typed = stored as SSEEvent[];

                // sort newest → oldest
                typed.sort(
                    (a, b) =>
                        new Date(b.created_at).getTime() -
                        new Date(a.created_at).getTime()
                );

                // deduplication set
                typed.forEach((e) => eventIDsRef.current.add(e.id));

                setEvents(typed);
            })
            .catch((err) =>
                setError(err instanceof Error ? err : new Error(String(err)))
            )
            .finally(() => setIsLoading(false));
    }, []);

    // SSE connection
    useEffect(() => {
        if (!isAuthenticated || authLoading) return;

        let es: EventSource | undefined;
        let cancelled = false;

        async function connect() {
            if (cancelled) return;
            setError(null);

            try {
                const lastID = await getLastEventID();
                if (cancelled) return;

                const url = new URL(`${API_URL}/events`);
                if (lastID !== null) url.searchParams.set("lastEventID", String(lastID));

                es = new EventSource(url.toString(), { withCredentials: true });

                es.onmessage = async (e) => {
                    try {
                        const raw = JSON.parse(e.data);
                        const payload = JSON.parse(atob(raw.payload));
                        const event: SSEEvent = { ...raw, payload };

                        if (eventIDsRef.current.has(event.id)) return;
                        eventIDsRef.current.add(event.id);

                        await saveEvent(event);
                        setEvents((prev) => [event, ...prev]);
                        setLastEvent(event);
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
        <EventsContext.Provider value={{ events, lastEvent, isLoading, error }}>
            {children}
        </EventsContext.Provider>
    );
}
