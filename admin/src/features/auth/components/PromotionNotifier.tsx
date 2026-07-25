import { useEffect, useRef } from "react";
import { toaster } from "@/components/ui";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth/context";
import { useLanguage } from "@/i18n";

// Renders nothing — watches for the live "users" SSE entity and fires a
// toast the moment the logged-in user's own is_superuser flips false→true
// while connected. Promotion is additive (nobody loses access when someone
// else is promoted), so unlike the old ownership-transfer notice there's no
// persisted ack-pending state: an offline promotion just surfaces as the
// crown badge/unlocked controls being there next time the page loads.
export function PromotionNotifier() {
    const { userIsSuperuser, refetchUser } = useAuth();
    const { lastEvent } = useEvents();
    const { t } = useLanguage();

    const hasMountedRef = useRef(false);
    const prevIsSuperuserRef = useRef(userIsSuperuser);

    useEffect(() => {
        if (lastEvent?.entity === "users") {
            void refetchUser();
        }
    }, [lastEvent, refetchUser]);

    useEffect(() => {
        if (!hasMountedRef.current) {
            hasMountedRef.current = true;
            prevIsSuperuserRef.current = userIsSuperuser;
            return;
        }

        if (!prevIsSuperuserRef.current && userIsSuperuser) {
            toaster.create({
                title: t('promotion.toastTitle'),
                description: t('promotion.toastDescription'),
                type: "info",
                duration: 6000,
                closable: true,
            });
        }
        prevIsSuperuserRef.current = userIsSuperuser;
    }, [userIsSuperuser, t]);

    return null;
}
