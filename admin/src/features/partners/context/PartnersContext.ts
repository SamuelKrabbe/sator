import { createContext, useContext } from "react";
import type {
  PartnerResponse,
  PartnerBrand,
  CreatePartnerRequest,
  UpdatePartnerRequest,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  DefaultBrsBrandInfo,
} from "@/features/partners";

interface PartnersContextType {
  partners: PartnerResponse[];
  partnersCount: number;

  allBrands: PartnerBrand[];

  isLoading: boolean;
  isBrandsLoading: boolean;
  error: Error | string | null;

  create: (data: CreatePartnerRequest) => Promise<void>;
  update: (id: string, data: UpdatePartnerRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;
  refetch: () => Promise<void>;

  createBrand: (partnerId: string, data: CreatePartnerBrandRequest) => Promise<void>;
  updateBrand: (id: string, data: UpdatePartnerBrandRequest) => Promise<void>;
  removeBrand: (id: string) => Promise<void>;
  refetchBrands: () => Promise<void>;
  suggestBrandCode: () => Promise<string>;
  getDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;
}

export const PartnersContext = createContext<PartnersContextType>({
  partners: [],
  partnersCount: 0,
  allBrands: [],
  isLoading: true,
  isBrandsLoading: false,
  error: null,

  create: async () => {},
  update: async () => {},
  remove: async () => {},
  refetch: async () => {},
  createBrand: async () => {},
  updateBrand: async () => {},
  removeBrand: async () => {},
  refetchBrands: async () => {},
  suggestBrandCode: async () => "",
  getDefaultBrsBrandInfo: async () => null,
});

export const usePartners = () => useContext(PartnersContext);
