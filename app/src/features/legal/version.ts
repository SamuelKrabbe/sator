// Bump this whenever any PRIVACY_POLICY.*.md or TERMS_OF_USE.*.md changes materially.
// Users who already accepted an older version will be prompted again.
//
// Its own module because every screen checks acceptance: living in documents.ts
// it dragged all six raw .md files into the entry chunk.
export const LEGAL_VERSION = "2026-08-16";
