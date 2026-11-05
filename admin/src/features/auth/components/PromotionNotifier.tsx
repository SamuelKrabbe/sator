import { useEffect, useRef } from "react";
import { toaster } from "@/components/ui";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
import { useAuth } from "@/features/auth/context";
import { useLanguage } from "@/i18n";

/** Não renderiza nada: avisa no instante em que o is_superuser do próprio usuário vira com ele
    conectado. Promoção só acrescenta, então uma feita offline não precisa de ack persistido. */
export function PromotionNotifier() {
    const { userIsSuperuser, refetchUser } = useAuth();
    const { t } = useLanguage();

    const hasMountedRef = useRef(false);
    const prevIsSuperuserRef = useRef(userIsSuperuser);

    useEntitySync(SSE_ENTITIES.users, () => {
        void refetchUser();
    });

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
