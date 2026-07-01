import { createContext, useContext } from "react";
import type { UserResponse } from "@/features/users/types";

export interface AuthContextValue {
  user: UserResponse | null;
  userIsOwner: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: UserResponse | null) => void;
  refetchUser: () => void;
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  userIsOwner: false,
  isAuthenticated: false,
  isLoading: true,
  setUser: () => { },
  refetchUser: () => { },
});

export function useAuth() {
  return useContext(AuthContext);
}
