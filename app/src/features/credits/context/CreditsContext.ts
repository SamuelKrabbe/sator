import { createContext, useContext } from "react";
import type { Credit } from "../types";

export interface CreditsContextValue {
  // null until the cache has been read; [] is "none configured or never fetched".
  credits: Credit[] | null;
}

export const CreditsContext = createContext<CreditsContextValue>({ credits: null });

export const useCredits = () => useContext(CreditsContext);
