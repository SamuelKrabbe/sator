import { createContext, useContext } from "react";
import type { 
  CultivarResponse, 
  CultivarDetailsResponse,
  CultivarCreateRequest,
  CultivarUpdateRequest,
  CultivarDetailsRequest
} from "@/features/cultivars";

interface CultivarsContextType {
  // Cultivars State
  cultivars: CultivarResponse[];
  cultivarsCount: number;
  
  // Details State
  details: CultivarDetailsResponse | null;
  cultivarId: string | null;
  setCultivarId: (id: string | null) => void;
  
  // Global Domain State
  isLoading: boolean;
  isDetailsLoading: boolean;
  error: Error | string | null;
  refetch: () => Promise<void>;

  // Cultivar Mutations
  create: (data: CultivarCreateRequest) => Promise<void>;
  update: (id: string, data: CultivarUpdateRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;

  // Cultivar Details Mutations
  saveDetails: (data: CultivarDetailsRequest) => Promise<void>;
  removeDetails: () => Promise<void>;
}

export const CultivarsContext = createContext<CultivarsContextType>({
  cultivars: [],
  cultivarsCount: 0,
  details: null,
  cultivarId: null,
  setCultivarId: () => {},
  isLoading: true,
  isDetailsLoading: true,
  error: null,
  refetch: async () => {},

  // Placeholder stubs for mutations
  create: async () => {},
  update: async () => {},
  remove: async () => {},
  saveDetails: async () => {},
  removeDetails: async () => {},
});

export const useCultivars = () => useContext(CultivarsContext);
