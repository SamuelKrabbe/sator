// Kept apart from the backend's strings, so a typo mismatches silently: check renames
// against api/internal/*/service.go. A staff session sees every entity.
export const SSE_ENTITIES = {
  cultivars: ["cultivars", "cultivar_details"],
  standards: ["brand_standards"],
  partners: ["partners"],
  brands: ["brands"],
  partnerBrands: ["partner_brands"],
  users: ["users"],
  footerEntries: ["footer_entries"],
  negotiations: ["negotiations"],
} as const;
