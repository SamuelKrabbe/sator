import { useState, useEffect, useRef, type ReactNode } from "react";
import { 
  type SessionEndReason,
  type SSEEvent,
  saveLastEvent, 
  getLastEventID, 
  EventsContext 
} from "@/features/events";
// Imported by path, not through the auth barrel: that barrel pulls in
// AuthProvider, which imports this module back.
import { refreshSession } from "@/features/auth/api/auth";
import { apiURL } from "@/lib/api";

const API_URL = apiURL("");

// Anything but a deactivation reads as staff ending the session, which is also
// what an API older than the reason means by its bare frame.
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

    const esRef = useRef<EventSource | null>(null);
    const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const cancelledRef = useRef(false);
    const attemptsRef = useRef(0);

    useEffect(() => {
        cancelledRef.current = false;

        function retryLater(connect: () => void) {
            const delay = Math.min(RETRY_BASE_MS * 2 ** attemptsRef.current, RETRY_MAX_MS);
            attemptsRef.current += 1;
            retryTimeoutRef.current = setTimeout(connect, delay);
        }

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
                // A stream that died on an expired access cookie stays dead:
                // EventSource sends no header and cannot renew one itself.
                if (attemptsRef.current > 0) await refreshSession();
                if (cancelledRef.current) return;

                const lastID = await getLastEventID();
                if (cancelledRef.current) return;

                const url = new URL(`${API_URL}/events`);
                if (lastID !== null) url.searchParams.set("lastEventID", String(lastID));

                const es = new EventSource(url.toString(), { withCredentials: true });
                esRef.current = es;

                es.onopen = () => {
                    attemptsRef.current = 0;
                    setError(null);
                };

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
                es.addEventListener("session_revoked", (e) => {
                    setRevokeReason(revokeReasonOf(e.data));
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
                        retryLater(connect);
                    }
                };
            } catch (err) {
                if (!cancelledRef.current) {
                    setError(err instanceof Error ? err : new Error(String(err)));
                    retryLater(connect);
                }
            }
        }

        const handleOnline = () => {
            if (retryTimeoutRef.current) {
                clearTimeout(retryTimeoutRef.current);
                retryTimeoutRef.current = null;
            }
            // The wait was for the network, not for a server that keeps refusing:
            // don't make a device that just came back sit through a long backoff.
            attemptsRef.current = Math.min(attemptsRef.current, 1);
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
        <EventsContext.Provider value={{ lastEvent, error, revokedAt, revokeReason, refreshAt }}>
            {children}
        </EventsContext.Provider>
    );
}
