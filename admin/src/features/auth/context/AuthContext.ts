import { createContext, useContext } from "react";
import { type AuthUserResponse } from "@/features/users";

export interface AuthContextType {
  user: AuthUserResponse | null;
  userIsSuperuser: boolean;
  isAuthenticated: boolean;
  isLoading: boolean;
  handleLogout: () => void;
  setUser: (user: AuthUserResponse | null) => void;
  refetchUser: () => void;
}

export const AuthContext = createContext<AuthContextType>({
  user: null,
  userIsSuperuser: false,
  isAuthenticated: false,
  isLoading: true,
  handleLogout: () => { },
  setUser: () => { },
  refetchUser: () => { },
});

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within a AuthProvider");
    }
    return context;
}
