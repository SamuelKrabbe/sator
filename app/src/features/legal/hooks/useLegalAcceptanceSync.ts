import { useEffect } from "react";
import { LEGAL_VERSION } from "@/features/legal/version";
import { recordLegalAcceptance } from "../api/legal";

const SYNCED_KEY = "legalAcceptanceSynced";

// The acceptance gate runs above the router and before sign-in, so there is no
// session to attach the proof to. This posts it once a session exists; the
// endpoint is idempotent on (subject, version), so a repeat POST is harmless.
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
