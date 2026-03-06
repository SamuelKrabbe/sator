import { createContext, useContext } from "react";
import type { CultivarDetailsResponse } from "@/types";

interface CultivarDetailsContextValue {
  details: CultivarDetailsResponse | null;
  isLoading: boolean;
  error: string | null;
  cultivarId: string | null;
  setCultivarId: (id: string | null) => void;
  refetch: () => Promise<void>;
}

export const CultivarDetailsContext = createContext<CultivarDetailsContextValue>({
  details: null,
  isLoading: false,
  error: null,
  cultivarId: null,
  setCultivarId: () => { },
  refetch: async () => { },
});

export const useCultivarDetails = () => useContext(CultivarDetailsContext);
