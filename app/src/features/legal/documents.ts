import type { Language } from "@/i18n";

import privacyPt from "./assets/PRIVACY_POLICY.pt.md?raw";
import privacyEn from "./assets/PRIVACY_POLICY.en.md?raw";
import privacyEs from "./assets/PRIVACY_POLICY.es.md?raw";
import termsPt from "./assets/TERMS_OF_USE.pt.md?raw";
import termsEn from "./assets/TERMS_OF_USE.en.md?raw";
import termsEs from "./assets/TERMS_OF_USE.es.md?raw";

// Bump this whenever any PRIVACY_POLICY.*.md or TERMS_OF_USE.*.md changes materially.
// Users who already accepted an older version will be prompted again.
export const LEGAL_VERSION = "2026-07-23";

export type LegalDocument = "privacy" | "terms";

interface LegalDocumentSet {
    privacy: { title: string; markdown: string };
    terms: { title: string; markdown: string };
}

const documentsByLanguage: Record<Language, LegalDocumentSet> = {
    pt: {
        privacy: { title: "Política de Privacidade", markdown: privacyPt },
        terms: { title: "Termos de Uso", markdown: termsPt },
    },
    en: {
        privacy: { title: "Privacy Policy", markdown: privacyEn },
        terms: { title: "Terms of Use", markdown: termsEn },
    },
    es: {
        privacy: { title: "Política de Privacidad", markdown: privacyEs },
        terms: { title: "Términos de Uso", markdown: termsEs },
    },
};

export function getDocuments(language: Language): LegalDocumentSet {
    return documentsByLanguage[language];
}
