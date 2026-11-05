// Mantidas à parte das strings do backend, então um erro de digitação diverge em silêncio:
// confira renomeações em api/internal/*/service.go e na allowlist sse.brandVisibleEntities.
export const SSE_ENTITIES = {
  cultivars: ["cultivars", "cultivar_details"],
  standards: ["brand_standards"],
  partners: ["partners"],
  footerEntries: ["footer_entries"],
} as const;
