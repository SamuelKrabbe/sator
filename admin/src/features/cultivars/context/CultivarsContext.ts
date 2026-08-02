import { createContext, useContext } from "react";
import type { 
  CultivarResponse, 
  CultivarDetailsResponse,
  CultivarCreateRequest,
  CultivarUpdateRequest,
  CultivarDetailsRequest
} from "@/features/cultivars";

interface CultivarsContextType {
  cultivars: CultivarResponse[];
  cultivarsCount: number;

  details: CultivarDetailsResponse | null;
  cultivarId: string | null;
  setCultivarId: (id: string | null) => void;

  isLoading: boolean;
  isDetailsLoading: boolean;
  error: Error | string | null;
  refetch: () => Promise<void>;

  create: (data: CultivarCreateRequest) => Promise<void>;
  update: (id: string, data: CultivarUpdateRequest) => Promise<void>;
  remove: (id: string) => Promise<void>;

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

  create: async () => {},
  update: async () => {},
  remove: async () => {},
  saveDetails: async () => {},
  removeDetails: async () => {},
});

export const useCultivars = () => useContext(CultivarsContext);
