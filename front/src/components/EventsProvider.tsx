import { useState, useEffect, useRef, type ReactNode } from "react";
import { saveEvent, getLastEventID, getAllEvents } from "@/stores/eventStore";
import { EventsContext } from "@/contexts/events";
import { type SSEEvent } from "@/types";
import { apiURL } from "@/api/config";

const API_URL = apiURL("");

export function EventsProvider({ children }: { children: ReactNode }) {
    const [events, setEvents] = useState<SSEEvent[]>([]);
    const [lastEvent, setLastEvent] = useState<SSEEvent | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const eventIDsRef = useRef<Set<number>>(new Set());
    const esRef = useRef<EventSource | null>(null);
    const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelledRef = useRef(false);

    // Load persisted events from IndexedDB on mount
    useEffect(() => {
        getAllEvents()
            .then((stored) => {
                const typed = stored as SSEEvent[];
                typed.sort(
                    (a, b) =>
                        new Date(b.created_at).getTime() -
                        new Date(a.created_at).getTime()
                );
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
        cancelledRef.current = false;

        async function connect() {
            if (cancelledRef.current) return;

            // Close any existing connection before opening a new one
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

        // Reconnect immediately when the device comes back online,
        // replaying any missed events via lastEventID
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
        <EventsContext.Provider value={{ events, lastEvent, isLoading, error }}>
            {children}
        </EventsContext.Provider>
    );
}
