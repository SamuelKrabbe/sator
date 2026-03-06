import { createContext, useContext } from "react";
import type { CultivarResponse } from "@/types";

interface CultivarsContextValue {
  cultivars: CultivarResponse[];
  cultivarsCount: number;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

export const CultivarsContext = createContext<CultivarsContextValue>({
  cultivars: [],
  cultivarsCount: 0,
  isLoading: true,
  error: null,
  refetch: async () => { },
});

export const useCultivars = () => useContext(CultivarsContext);
