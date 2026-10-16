import * as api from "@/features/cultivars/api";
import * as detailsCache from "@/features/cultivars/storage/cultivarDetailsStorage";
import * as cultivarCache from "@/features/cultivars/storage/cultivarStorage";
import { replaceCultivarCache } from "@/features/cultivars/storage/cultivarCache";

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

  // The drawer edits from this record and the update replaces non-text columns, so
  // the cache alone could overwrite another staff member's newer values. No details on
  // the server means a cached record is stale too, or the save would PATCH a deleted row.
  async refreshDetails(cultivarId: string): Promise<CultivarDetailsResponse | null> {
    const { details } = await api.getCultivarWithDetailsByID(cultivarId);
    if (details) {
      await detailsCache.cacheCultivarDetails(details);
      return details;
    }
    const stale = await detailsCache.getCachedCultivarDetailsByCultivarID(cultivarId);
    if (stale) await detailsCache.deleteCachedCultivarDetailsByID(stale.id);
    return null;
  },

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

    await replaceCultivarCache(cultivarsToCache, detailsToCache);

    return cultivarsToCache;
  },
};
