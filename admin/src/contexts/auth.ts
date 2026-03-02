import { createContext, useContext } from "react";
import type { UserResponse } from "@/types";

export interface AuthContextValue {
  user: UserResponse | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: UserResponse | null) => void;
  refetchUser: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  setUser: () => { },
  refetchUser: () => { },
});

export function useAuth() {
  return useContext(AuthContext);
}
