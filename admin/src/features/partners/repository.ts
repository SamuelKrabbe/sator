import * as api from "@/features/partners/api";
import * as partnerCache from "@/features/partners/storage/partnerStorage";
import * as brandsCache from "@/features/partners/storage/brandsStorage";
import * as codesCache from "@/features/partners/storage/partnerBrandsStorage";

import type {
  CreatePartnerRequest,
  UpdatePartnerRequest,
  PartnerResponse,
  Brand,
  CreateBrandRequest,
  UpdateBrandRequest,
  PartnerBrand,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  DefaultBrsBrandInfo,
} from "@/features/partners";

export const PartnersRepository = {
  getCachedPartners: () => partnerCache.listCachedPartners(),
  getCachedPartnerByID: (id: string) => partnerCache.getCachedPartnerByID(id),
  getCachedAllBrands: () => brandsCache.listCachedBrands(),
  getCachedAllCodes: () => codesCache.listCachedPartnerBrands(),

  async createPartner(data: CreatePartnerRequest): Promise<PartnerResponse> {
    const networkItem = await api.createPartner(data);
    await partnerCache.cachePartner(networkItem);
    return networkItem;
  },

  async updatePartner(id: string, data: UpdatePartnerRequest): Promise<PartnerResponse> {
    const networkItem = await api.updatePartner(id, data);
    await partnerCache.cachePartner(networkItem);
    return networkItem;
  },

  async deletePartner(id: string): Promise<void> {
    await api.deletePartner(id);
    await partnerCache.deleteCachedPartnerByID(id);
  },

  async createBrand(partnerId: string, data: CreateBrandRequest): Promise<Brand> {
    const networkItem = await api.createBrand(partnerId, data);
    await brandsCache.cacheBrand(networkItem);
    return networkItem;
  },

  async updateBrand(id: string, data: UpdateBrandRequest): Promise<Brand> {
    const networkItem = await api.updateBrand(id, data);
    await brandsCache.cacheBrand(networkItem);
    return networkItem;
  },

  async deleteBrand(id: string): Promise<void> {
    await api.deleteBrand(id);
    await brandsCache.deleteCachedBrandByID(id);
  },

  async createCode(data: CreatePartnerBrandRequest): Promise<PartnerBrand> {
    const networkItem = await api.createPartnerBrand(data);
    await codesCache.cachePartnerBrand(networkItem);
    return networkItem;
  },

  async updateCode(id: string, data: UpdatePartnerBrandRequest): Promise<PartnerBrand> {
    const networkItem = await api.updatePartnerBrand(id, data);
    await codesCache.cachePartnerBrand(networkItem);
    return networkItem;
  },

  async deleteCode(id: string): Promise<void> {
    await api.deletePartnerBrand(id);
    await codesCache.deleteCachedPartnerBrandByID(id);
  },

  async suggestCode(): Promise<string> {
    return api.suggestPartnerBrandCode();
  },

  async getDefaultBrsBrandInfo(): Promise<DefaultBrsBrandInfo | null> {
    return api.getDefaultBrsBrandInfo();
  },

  async syncPartnersWithServer(): Promise<PartnerResponse[]> {
    const partners = await api.getPartners({});

    await partnerCache.replaceCachedPartners(partners);

    return partners;
  },

  async syncAllBrandsWithServer(): Promise<Brand[]> {
    const brands = await api.getAllBrands();

    await brandsCache.replaceCachedBrands(brands);

    return brands;
  },

  async syncAllCodesWithServer(): Promise<PartnerBrand[]> {
    const codes = await api.getAllPartnerBrands();

    await codesCache.replaceCachedPartnerBrands(codes);

    return codes;
  },
};
