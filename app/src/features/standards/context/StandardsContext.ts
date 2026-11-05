import { createContext, useContext } from "react";
import type { StandardWithPms } from "@/features/standards";

export interface StandardsContextValue {
  standards: StandardWithPms[];
  isLoading: boolean;
  error: Error | string | null;
  refetch: () => Promise<void>;
  /**
   * Vazio e nunca buscado para marca que pode vender BRS: os padrões dela já são
   * a resposta certa.
   */
  brsStandards: StandardWithPms[];
  brsStandardsLoading: boolean;
  brsStandardsError: Error | string | null;
}

export const StandardsContext = createContext<StandardsContextValue>({
  standards: [],
  isLoading: true,
  error: null,
  refetch: async () => {},
  brsStandards: [],
  brsStandardsLoading: false,
  brsStandardsError: null,
});

export const useStandardsContext = () => useContext(StandardsContext);
