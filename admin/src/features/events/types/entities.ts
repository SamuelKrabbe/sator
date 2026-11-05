// Separadas das strings do backend, então um erro de digitação falha em silêncio: confira renomes
// em api/internal/*/service.go. Uma sessão de staff vê todas as entidades.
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
