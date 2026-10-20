import { useState, useEffect, type ReactNode } from "react";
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
    const [sessionKey, bindSession] = useState<string | null>(null);

    useEffect(() => {
        if (sessionKey === null) return;

        // Per run, not refs: a connect still awaiting for the previous brand must see
        // its own run cancelled, not the next run's fresh flag.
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

            // The error is not cleared here: only onopen proves the link is back, and a
            // clear at every retry makes useOffline drop the icon and restart its delay.
            try {
                // A stream that died on an expired access cookie stays dead:
                // EventSource sends no header and cannot renew one itself.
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

                // A named frame, carried outside the numbered stream: this is not a
                // change to catch up on, it is an order to stop.
                source.addEventListener("session_revoked", (e) => {
                    setRevokeReason(revokeReasonOf(e.data));
                    setRevokedAt(Date.now());
                });

                // Not a change to catch up on either: an order to refetch this
                // session's own brand and the standards resolved under it.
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
            // The wait was for the network, not for a server that keeps refusing:
            // don't make a device that just came back sit through a long backoff.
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
