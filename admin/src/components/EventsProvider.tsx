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
    const { isAuthenticated, isLoading } = useAuth();
    const eventIDsRef = useRef<Set<number>>(new Set());

    useEffect(() => {
        getAllEvents().then((stored) => {
            const typed = stored as SSEEvent[];
            typed.forEach((e) => eventIDsRef.current.add(e.id));
            setEvents(typed);
        });
    }, []);

    useEffect(() => {
        if (!isAuthenticated || isLoading) return;

        let es: EventSource | undefined;
        let cancelled = false;

        async function connect() {
            if (cancelled) return;
            const lastID = await getLastEventID();
            if (cancelled) return;

            const url = new URL(`${API_URL}/events`);
            if (lastID !== null) url.searchParams.set("lastEventID", String(lastID));

            es = new EventSource(url.toString(), { withCredentials: true });

            es.onmessage = async (e) => {
                const raw = JSON.parse(e.data);
                const payload = JSON.parse(atob(raw.payload));
                const event: SSEEvent = { ...raw, payload };

                if (eventIDsRef.current.has(event.id)) return;
                eventIDsRef.current.add(event.id);

                await saveEvent(event);
                setEvents((prev) => [event, ...prev]);
                setLastEvent(event);
            };

            es.onerror = () => {
                es?.close();
                if (!cancelled) setTimeout(connect, 3000);
            };
        }

        connect();
        return () => {
            cancelled = true;
            es?.close();
        };
    }, [isAuthenticated, isLoading]);

    return (
        <EventsContext.Provider value={{ events, lastEvent }}>
            {children}
        </EventsContext.Provider>
    );
}
