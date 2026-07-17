import privacy from "./assets/PRIVACY_POLICY.md?raw";
import terms from "./assets/TERMS_OF_USE.md?raw";

// Bump this whenever PRIVACY_POLICY.md or TERMS_OF_USE.md changes materially.
// Users who already accepted an older version will be prompted again.
export const LEGAL_VERSION = "2026-07-17";

export const documents = {
    privacy: {
        title: "Política de Privacidade",
        markdown: privacy,
    },
    terms: {
        title: "Termos de Uso",
        markdown: terms,
    },
} as const;

export type LegalDocument = keyof typeof documents;
