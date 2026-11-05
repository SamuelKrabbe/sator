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

  // O update substitui as colunas que não são texto, então um registro em cache poderia sobrescrever
  // valores mais novos. Sem detalhes no servidor o cache também está velho: seria PATCH numa linha morta.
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

  // Um só GET em `/detailed` atualiza os dois stores numa ida à rede.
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
