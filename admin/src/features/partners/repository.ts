import * as api from "@/features/partners/api";
import * as partnerCache from "@/features/partners/storage/partnerStorage";
import * as brandCache from "@/features/partners/storage/partnerBrandsStorage";

import type {
  CreatePartnerRequest,
  UpdatePartnerRequest,
  PartnerResponse,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  PartnerBrand,
  DefaultBrsBrandInfo,
} from "@/features/partners";

export const PartnersRepository = {
  // ==========================================
  // READ OPERATIONS (Local Cache Direct Access)
  // ==========================================

  getCachedPartners: () => partnerCache.listCachedPartners(),
  getCachedPartnerByID: (id: string) => partnerCache.getCachedPartnerByID(id),
  getCachedBrandsByPartnerID: (partnerId: string) => brandCache.getCachedPartnerBrandsByPartnerID(partnerId),

  // ==========================================
  // UNIFIED MUTATIONS (Dual-Writes: API + Cache)
  // ==========================================

  async createPartner(data: CreatePartnerRequest): Promise<PartnerResponse> {
    const networkItem = await api.createPartner(data);
    await partnerCache.cachePartner(networkItem); // Auto-cache
    return networkItem;
  },

  async updatePartner(id: string, data: UpdatePartnerRequest): Promise<PartnerResponse> {
    const networkItem = await api.updatePartner(id, data);
    await partnerCache.cachePartner(networkItem); // Auto-cache updates
    return networkItem;
  },

  async deletePartner(id: string): Promise<void> {
    await api.deletePartner(id);
    await partnerCache.deleteCachedPartnerByID(id); // Auto-remove from cache
  },

  async createPartnerBrand(partnerId: string, data: CreatePartnerBrandRequest): Promise<PartnerBrand> {
    const networkItem = await api.createPartnerBrand(partnerId, data);
    await brandCache.cachePartnerBrand(networkItem); // Auto-cache
    return networkItem;
  },

  async updatePartnerBrand(id: string, data: UpdatePartnerBrandRequest): Promise<PartnerBrand> {
    const networkItem = await api.updatePartnerBrand(id, data);
    await brandCache.cachePartnerBrand(networkItem); // Auto-cache updates
    return networkItem;
  },

  async deletePartnerBrand(id: string): Promise<void> {
    await api.deletePartnerBrand(id);
    await brandCache.deleteCachedPartnerBrandByID(id); // Auto-remove from cache
  },

  async suggestPartnerBrandCode(): Promise<string> {
    return api.suggestPartnerBrandCode();
  },

  async getDefaultBrsBrandInfo(): Promise<DefaultBrsBrandInfo | null> {
    return api.getDefaultBrsBrandInfo();
  },

  // ==========================================
  // BACKGROUND SYNCHRONIZATION
  // ==========================================

  async syncPartnersWithServer(): Promise<PartnerResponse[]> {
    const partners = await api.getPartners({});

    await partnerCache.deleteCachedPartners();
    if (partners.length > 0) {
      await partnerCache.cachePartners(partners);
    }

    return partners;
  },

  async syncBrandsWithServer(partnerId: string): Promise<PartnerBrand[]> {
    const brands = await api.getPartnerBrands(partnerId);

    await brandCache.deleteCachedPartnerBrandsByPartnerID(partnerId);
    if (brands.length > 0) {
      await brandCache.cachePartnerBrands(brands);
    }

    return brands;
  },
};
