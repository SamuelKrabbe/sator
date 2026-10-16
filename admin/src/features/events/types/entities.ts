// The SSE entity vocabulary, maintained separately from the backend's own strings
// and typo-mismatching silently. One file, so a rename can be checked against
// api/internal/*/service.go in one place. A staff session sees every entity;
// sse.brandVisibleEntities only narrows what a brand session is sent.
export const SSE_ENTITIES = {
  cultivars: ["cultivars", "cultivar_details"],
  standards: ["brand_standards"],
  partners: ["partners"],
  brands: ["brands"],
  partnerBrands: ["partner_brands"],
  users: ["users"],
  footerEntries: ["footer_entries"],
} as const;
