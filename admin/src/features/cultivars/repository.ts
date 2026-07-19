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
  // ==========================================
  // READ OPERATIONS (Local Cache Direct Access)
  // ==========================================

  getCachedCultivars: () => cultivarCache.listCachedCultivars(),
  getCachedCultivarByID: (id: string) => cultivarCache.getCachedCultivarByID(id),
  getCachedDetailsByCultivarID: (cultivarId: string) => detailsCache.getCachedCultivarDetailsByCultivarID(cultivarId),

  // ==========================================
  // UNIFIED MUTATIONS (Dual-Writes: API + Cache)
  // ==========================================

  async createCultivar(data: CultivarCreateRequest): Promise<CultivarResponse> {
    const networkItem = await api.createCultivar(data);
    await cultivarCache.cacheCultivar(networkItem); // Auto-cache
    return networkItem;
  },

  async updateCultivar(id: string, data: CultivarUpdateRequest): Promise<CultivarResponse> {
    const networkItem = await api.updateCultivar(id, data);
    await cultivarCache.cacheCultivar(networkItem); // Auto-cache updates
    return networkItem;
  },

  async deleteCultivar(id: string): Promise<void> {
    await api.deleteCultivar(id);
    await cultivarCache.deleteCachedCultivarByID(id); // Auto-remove from cache
  },

  async saveDetails(
    cultivarId: string,
    data: CultivarDetailsRequest,
    hasExistingDetails: boolean
  ): Promise<CultivarDetailsResponse> {
    let savedDetails: CultivarDetailsResponse;

    // Direct routing based on pre-existing state
    if (hasExistingDetails) {
      savedDetails = await api.updateCultivarDetails(cultivarId, data);
    } else {
      savedDetails = await api.createCultivarDetails(cultivarId, data);
    }

    await detailsCache.cacheCultivarDetails(savedDetails); // Auto-cache details
    return savedDetails;
  },

  async deleteDetails(cultivarId: string, detailsId: string): Promise<void> {
    await api.deleteCultivarDetails(cultivarId);
    await detailsCache.deleteCachedCultivarDetailsByID(detailsId); // Auto-remove details from cache
  },

  // ==========================================
  // BACKGROUND SYNCHRONIZATION
  // ==========================================

  /**
   * Performs an optimized global background synchronization.
   * Leverages the unified `/detailed` endpoint to refresh both stores 
   * in a single network trip instead of using multi-step loops.
   */
  async syncDomainWithServer(): Promise<CultivarResponse[]> {
    // Fetch everything from the unified endpoint in one single HTTP request
    const detailedList = await api.getCultivarsWithDetails();

    const cultivarsToCache: CultivarResponse[] = [];
    const detailsToCache: CultivarDetailsResponse[] = [];

    // Split the payload cleanly into separate database tracking arrays
    detailedList.forEach((item) => {
      // Extract base cultivar data
      const { details, ...baseCultivar } = item;
      cultivarsToCache.push(baseCultivar);

      // Extract nested details if they exist on the server
      if (details) {
        detailsToCache.push(details);
      }
    });

    // Wipe and replace local DB data using atomic transactions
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
