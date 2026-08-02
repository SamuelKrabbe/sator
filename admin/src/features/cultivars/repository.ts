import * as api from "@/features/cultivars/api";
import * as detailsCache from "@/features/cultivars/storage/cultivarDetailsStorage";
import * as cultivarCache from "@/features/cultivars/storage/cultivarStorage";

import type {
  CultivarCreateRequest,
  CultivarUpdateRequest,
  CultivarResponse,
  CultivarDetailsRequest,
  CultivarDetailsResponse,
} from "@/features/cultivars";

export const CultivarsRepository = {
  getCachedCultivars: () => cultivarCache.listCachedCultivars(),
  getCachedCultivarByID: (id: string) => cultivarCache.getCachedCultivarByID(id),
  getCachedDetailsByCultivarID: (cultivarId: string) => detailsCache.getCachedCultivarDetailsByCultivarID(cultivarId),

  async createCultivar(data: CultivarCreateRequest): Promise<CultivarResponse> {
    const networkItem = await api.createCultivar(data);
    await cultivarCache.cacheCultivar(networkItem);
    return networkItem;
  },

  async updateCultivar(id: string, data: CultivarUpdateRequest): Promise<CultivarResponse> {
    const networkItem = await api.updateCultivar(id, data);
    await cultivarCache.cacheCultivar(networkItem);
    return networkItem;
  },

  async deleteCultivar(id: string): Promise<void> {
    await api.deleteCultivar(id);
    await cultivarCache.deleteCachedCultivarByID(id);
  },

  async saveDetails(
    cultivarId: string,
    data: CultivarDetailsRequest,
    hasExistingDetails: boolean
  ): Promise<CultivarDetailsResponse> {
    let savedDetails: CultivarDetailsResponse;

    if (hasExistingDetails) {
      savedDetails = await api.updateCultivarDetails(cultivarId, data);
    } else {
      savedDetails = await api.createCultivarDetails(cultivarId, data);
    }

    await detailsCache.cacheCultivarDetails(savedDetails);
    return savedDetails;
  },

  async deleteDetails(cultivarId: string, detailsId: string): Promise<void> {
    await api.deleteCultivarDetails(cultivarId);
    await detailsCache.deleteCachedCultivarDetailsByID(detailsId);
  },

  // Leverages the unified `/detailed` endpoint to refresh both stores in a
  // single network trip instead of using multi-step loops.
  async syncDomainWithServer(): Promise<CultivarResponse[]> {
    const detailedList = await api.getCultivarsWithDetails();

    const cultivarsToCache: CultivarResponse[] = [];
    const detailsToCache: CultivarDetailsResponse[] = [];

    detailedList.forEach((item) => {
      const { details, ...baseCultivar } = item;
      cultivarsToCache.push(baseCultivar);

      if (details) {
        detailsToCache.push(details);
      }
    });

    await cultivarCache.deleteCachedCultivars();
    if (cultivarsToCache.length > 0) {
      await cultivarCache.cacheCultivars(cultivarsToCache);
    }

    await detailsCache.deleteCachedCultivarDetails();
    if (detailsToCache.length > 0) {
      await Promise.all(
        detailsToCache.map((detail) => detailsCache.cacheCultivarDetails(detail))
      );
    }

    return cultivarsToCache;
  },
};
