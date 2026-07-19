import { createContext, useContext } from "react";
import type { AuthBrandResponse, PartnerResponse } from "@/features/partners";

type AuthContextType = {
    brand: AuthBrandResponse | null;
    partner: PartnerResponse | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    setBrand: (brand: AuthBrandResponse | null) => void;
    handleLogout: () => void;
};

export const AuthContext = createContext<AuthContextType>({
    brand: null,
    partner: null,
    isAuthenticated: false,
    isLoading: false,
    setBrand: () => {},
    handleLogout: () => {},
});

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error("useAuth must be used within a AuthProvider");
    }
    return context;
}
