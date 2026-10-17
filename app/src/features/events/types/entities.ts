// Kept apart from the backend's strings, so a typo mismatches silently: check renames
// against api/internal/*/service.go and the sse.brandVisibleEntities allowlist.
export const SSE_ENTITIES = {
  cultivars: ["cultivars", "cultivar_details"],
  standards: ["brand_standards"],
  partners: ["partners"],
  footerEntries: ["footer_entries"],
} as const;
