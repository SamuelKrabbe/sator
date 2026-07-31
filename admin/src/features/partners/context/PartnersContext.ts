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
  // Partners State
  partners: PartnerResponse[];
  partnersCount: number;

  // Brands State (global, across every partner)
  allBrands: PartnerBrand[];

  // Global Domain State
  isLoading: boolean;
  isBrandsLoading: boolean;
  error: Error | string | null;

  // Partner Mutations
  create: (data: CreatePartnerRequest) => Promise<void>;
  update: (id: string, data: UpdatePartnerRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;
  refetch: () => Promise<void>;

  // Partner Brand Mutations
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

  // Placeholder stubs for mutations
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
