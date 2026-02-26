import { useEffect, useState, type ReactNode } from "react";
import { createEventSource } from "@/api/events";
import { EventsContext } from "@/contexts/events";
import { type SSEEvent } from "@/contexts/events";

export function EventsProvider({ children }: { children: ReactNode }) {
    const [events, setEvents] = useState<SSEEvent[]>([]);

    useEffect(() => {
        const es = createEventSource();
        es.onmessage = (e) => {
            // console.log("RAW data:", e.data);
            const raw = JSON.parse(e.data);
            const payload = JSON.parse(atob(raw.payload));
            const event: SSEEvent = { ...raw, payload };
            setEvents((prev) => [event, ...prev]);
        };
        // es.onopen = () => console.log("SSE opened");
        es.onerror = (e) => {
            console.error("SSE error", e, "readyState:", es.readyState, "time:", Date.now());
            // just let it reconnect naturally, or handle CLOSED state only:
            // if (es.readyState === EventSource.CLOSED) { /* optionally recreate */ }
        };
        return () => es.close();
    }, []);

    return (
        <EventsContext.Provider value={events} >
            {children}
        </EventsContext.Provider>
    );
}
