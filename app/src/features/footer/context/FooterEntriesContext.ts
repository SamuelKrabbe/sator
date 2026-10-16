import { createContext, useContext } from "react";
import type { FooterEntry } from "../types";

export interface FooterEntriesContextValue {
  // null until the cache has been read; [] is "none configured or never fetched".
  entries: FooterEntry[] | null;
}

export const FooterEntriesContext = createContext<FooterEntriesContextValue>({ entries: null });

export const useFooterEntries = () => useContext(FooterEntriesContext);
