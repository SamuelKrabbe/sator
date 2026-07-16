import { createContext, useContext } from "react";
import type { AuthBrandResponse } from "@/features/partners";

type AuthContextType = {
    brand: AuthBrandResponse | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    setBrand: (brand: AuthBrandResponse | null) => void;
    logout: () => void;
};

export const AuthContext = createContext<AuthContextType>({
    brand: null,
    isAuthenticated: false,
    isLoading: false,
    setBrand: () => {},
    logout: () => {},
});

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within a AuthProvider");
    }
    return context;
}
