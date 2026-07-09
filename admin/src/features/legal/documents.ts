import privacy from "./assets/PRIVACY_POLICY.md?raw";
import terms from "./assets/TERMS_OF_USE.md?raw";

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
