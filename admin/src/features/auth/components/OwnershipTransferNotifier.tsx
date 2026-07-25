import { useEffect, useRef } from "react";
import { toaster } from "@/components/ui";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth/context";
import { acknowledgeOwnership } from "@/features/system";
import { useLanguage } from "@/i18n";

// Renders nothing — watches for `user.ownership_ack_pending`, which the
// backend keeps true (persisted on system_config, survives logout) until
// this session acknowledges it. That's what lets the "you're now the owner"
// toast still fire on a next-day login: the SSE broadcast at transfer time
// is live-only and misses anyone who wasn't connected at that moment, so the
// live listener below is only a same-session speedup, not the real trigger.
export function OwnershipTransferNotifier() {
    const { user, refetchUser, setUser } = useAuth();
    const { lastEvent } = useEvents();
    const { t } = useLanguage();

    const ackInFlightRef = useRef(false);

    useEffect(() => {
        if (lastEvent?.entity === "system") {
            void refetchUser();
        }
    }, [lastEvent, refetchUser]);

    useEffect(() => {
        if (!user?.ownership_ack_pending || ackInFlightRef.current) return;
        ackInFlightRef.current = true;

        toaster.create({
            title: t('ownershipTransferred.toastTitle'),
            description: t('ownershipTransferred.toastDescription'),
            type: "info",
            duration: 6000,
            closable: true,
        });

        acknowledgeOwnership()
            .then(() => setUser({ ...user, ownership_ack_pending: false }))
            .catch((err) => console.error("[OwnershipTransferNotifier] Failed to acknowledge ownership", err))
            .finally(() => { ackInFlightRef.current = false; });
    }, [user, t, setUser]);

    return null;
}
