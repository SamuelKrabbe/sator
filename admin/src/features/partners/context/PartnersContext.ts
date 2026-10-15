import { createContext, useContext } from "react";
import type {
  PartnerResponse,
  Brand,
  PartnerBrand,
  CreatePartnerRequest,
  UpdatePartnerRequest,
  CreateBrandRequest,
  UpdateBrandRequest,
  CreatePartnerBrandRequest,
  UpdatePartnerBrandRequest,
  DefaultBrsBrandInfo,
} from "@/features/partners";

interface PartnersContextType {
  partners: PartnerResponse[];
  partnersCount: number;

  allBrands: Brand[];
  allCodes: PartnerBrand[];

  isLoading: boolean;
  isBrandsLoading: boolean;
  isCodesLoading: boolean;
  error: Error | string | null;

  create: (data: CreatePartnerRequest) => Promise<void>;
  update: (id: string, data: UpdatePartnerRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;
  refetch: () => Promise<void>;

  createBrand: (partnerId: string, data: CreateBrandRequest) => Promise<void>;
  updateBrand: (id: string, data: UpdateBrandRequest) => Promise<void>;
  removeBrand: (id: string) => Promise<void>;
  refetchBrands: () => Promise<void>;
  getDefaultBrsBrandInfo: () => Promise<DefaultBrsBrandInfo | null>;

  createCode: (data: CreatePartnerBrandRequest) => Promise<void>;
  updateCode: (id: string, data: UpdatePartnerBrandRequest) => Promise<void>;
  removeCode: (id: string) => Promise<void>;
  refetchCodes: () => Promise<void>;
  suggestCode: () => Promise<string>;
}

export const PartnersContext = createContext<PartnersContextType>({
  partners: [],
  partnersCount: 0,
  allBrands: [],
  allCodes: [],
  isLoading: true,
  isBrandsLoading: false,
  isCodesLoading: false,
  error: null,

  create: async () => {},
  update: async () => {},
  remove: async () => {},
  refetch: async () => {},
  createBrand: async () => {},
  updateBrand: async () => {},
  removeBrand: async () => {},
  refetchBrands: async () => {},
  getDefaultBrsBrandInfo: async () => null,
  createCode: async () => {},
  updateCode: async () => {},
  removeCode: async () => {},
  refetchCodes: async () => {},
  suggestCode: async () => "",
});

export const usePartners = () => useContext(PartnersContext);
