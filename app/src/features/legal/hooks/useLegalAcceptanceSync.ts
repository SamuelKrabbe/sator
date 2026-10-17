import { useEffect } from "react";
import { LEGAL_VERSION } from "@/features/legal/version";
import { recordLegalAcceptance } from "../api/legal";

const SYNCED_KEY = "legalAcceptanceSynced";

// The gate runs before sign-in, with no session to attach the proof to, so this posts
// it once one exists. The endpoint is idempotent on (subject, version).
export function useLegalAcceptanceSync(isAuthenticated: boolean) {
    useEffect(() => {
        if (!isAuthenticated) return;

        let synced: string | null = null;
        try {
            synced = localStorage.getItem(SYNCED_KEY);
        } catch {
            // localStorage unavailable — POST every session rather than never.
        }
        if (synced === LEGAL_VERSION) return;

        let cancelled = false;
        recordLegalAcceptance(LEGAL_VERSION)
            .then(() => {
                if (cancelled) return;
                try {
                    localStorage.setItem(SYNCED_KEY, LEGAL_VERSION);
                } catch {
                    // Failing to remember only costs a redundant POST next time.
                }
            })
            .catch((err) => {
                // Acceptance is already recorded locally and the gate stays
                // satisfied; the next mount retries.
                console.warn("[legal] acceptance sync failed:", err);
            });

        return () => {
            cancelled = true;
        };
    }, [isAuthenticated]);
}
