import { createContext, useContext } from "react";

export interface User {
  id: string;
  email: string;
  role: string;
}

export interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: User | null) => void;
}

export const AuthContext = createContext<AuthContextValue>({
  user: null,
  isAuthenticated: false,
  isLoading: true,
  setUser: () => { },
});

export function useAuth() {
  return useContext(AuthContext);
}
