import { createContext, useContext } from "react";
import type { CultivarResponse, CultivarOptions } from "@/features/cultivars";

interface CultivarsContextValue {
  cultivars: CultivarResponse[];
  cultivarOptions: CultivarOptions[];
  cultivarsCount: number;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const CultivarsContext = createContext<CultivarsContextValue>({
  cultivars: [],
  cultivarOptions: [],
  cultivarsCount: 0,
  isLoading: true,
  error: null,
  refetch: async () => { },
});

export const useCultivars = () => useContext(CultivarsContext);
