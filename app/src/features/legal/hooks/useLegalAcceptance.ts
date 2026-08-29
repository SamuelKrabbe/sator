import { useState } from "react";
import { LEGAL_VERSION } from "@/features/legal/version";

const STORAGE_KEY = "legalAcceptance";

interface LegalAcceptanceRecord {
    version: string;
    acceptedAt: string;
}

function readAcceptance(): LegalAcceptanceRecord | null {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as LegalAcceptanceRecord;
    } catch {
        return null;
    }
}

export function useLegalAcceptance() {
    const [accepted, setAccepted] = useState(
        () => readAcceptance()?.version === LEGAL_VERSION,
    );

    function accept() {
        const record: LegalAcceptanceRecord = {
            version: LEGAL_VERSION,
            acceptedAt: new Date().toISOString(),
        };
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
        } catch {
            // localStorage unavailable (private mode, etc.) — acceptance
            // just won't persist across reloads; still let them through.
        }
        setAccepted(true);
    }

    return { accepted, accept };
}
