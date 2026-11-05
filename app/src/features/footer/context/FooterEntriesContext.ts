import { createContext, useContext } from "react";
import type { FooterEntry } from "../types";

export interface FooterEntriesContextValue {
  /** null até o cache ser lido; [] é "nenhuma entrada configurada ou nunca buscada". */
  entries: FooterEntry[] | null;
}

export const FooterEntriesContext = createContext<FooterEntriesContextValue>({ entries: null });

export const useFooterEntries = () => useContext(FooterEntriesContext);
