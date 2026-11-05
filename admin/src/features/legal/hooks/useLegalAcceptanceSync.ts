import { useEffect } from "react";
import { LEGAL_VERSION } from "../version";
import { recordLegalAcceptance } from "../api/legal";

const SYNCED_KEY = "legalAcceptanceSynced";

/** O gate roda antes do login, sem sessão para receber a prova, então isto a envia quando houver
    uma. O endpoint é idempotente em (subject, version). */
export function useLegalAcceptanceSync(isAuthenticated: boolean) {
    useEffect(() => {
        if (!isAuthenticated) return;

        let synced: string | null = null;
        try {
            synced = localStorage.getItem(SYNCED_KEY);
        } catch {
            // localStorage indisponível: envia a cada sessão em vez de nunca.
        }
        if (synced === LEGAL_VERSION) return;

        let cancelled = false;
        recordLegalAcceptance(LEGAL_VERSION)
            .then(() => {
                if (cancelled) return;
                try {
                    localStorage.setItem(SYNCED_KEY, LEGAL_VERSION);
                } catch {
                    // Não conseguir lembrar só custa um POST redundante da próxima vez.
                }
            })
            .catch((err) => {
                // O aceite já está registrado localmente e o gate continua
                // satisfeito; a próxima montagem tenta de novo.
                console.warn("[legal] acceptance sync failed:", err);
            });

        return () => {
            cancelled = true;
        };
    }, [isAuthenticated]);
}
