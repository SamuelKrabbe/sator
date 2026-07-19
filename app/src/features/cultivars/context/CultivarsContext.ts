import { createContext, useContext } from "react";
import type { 
  CultivarResponse, 
  CultivarOptions, 
  CultivarDetailsResponse 
} from "@/features/cultivars";

interface CultivarsContextType {
  // Cultivars State
  cultivars: CultivarResponse[];
  cultivarOptions: CultivarOptions[];
  cultivarsCount: number;
  
  // Details State
  details: CultivarDetailsResponse | null;
  cultivarId: string | null;
  setCultivarId: (id: string | null) => void;
  
  // Global Domain State
  isLoading: boolean;
  error: Error | string | null;
  refetch: () => Promise<void>;
}

export const CultivarsContext = createContext<CultivarsContextType>({
  cultivars: [],
  cultivarOptions: [],
  cultivarsCount: 0,
  details: null,
  cultivarId: null,
  setCultivarId: () => {},
  isLoading: true,
  error: null,
  refetch: async () => {},
});

export const useCultivars = () => useContext(CultivarsContext);
