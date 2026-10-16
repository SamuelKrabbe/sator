// The SSE entity vocabulary, maintained separately from the backend's own strings
// and typo-mismatching silently. One file, so a rename can be checked against
// api/internal/*/service.go and sse.brandVisibleEntities — the allowlist that
// decides what a brand session is ever sent — in one place.
export const SSE_ENTITIES = {
  cultivars: ["cultivars", "cultivar_details"],
  standards: ["brand_standards"],
  partners: ["partners"],
  footerEntries: ["footer_entries"],
} as const;
