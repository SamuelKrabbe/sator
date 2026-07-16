import React, { useState } from "react";
import type { AuthBrandResponse } from "@/features/partners";
import { AuthContext } from "@/features/auth";

declare const __APP_NAME__: string

const APP_NAMESPACE = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}`;
const STORAGE_KEY = `${APP_NAMESPACE}:partner_brand`;

function getCachedBrand(): AuthBrandResponse | null {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch {
        localStorage.removeItem(STORAGE_KEY);
        return null;
    }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [brand, setBrandState] = useState<AuthBrandResponse | null>(() => getCachedBrand());
    const [isLoading] = useState<boolean>(false);

    const setBrand = (newBrand: AuthBrandResponse | null) => {
        if (newBrand) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(newBrand));
        } else {
            localStorage.removeItem(STORAGE_KEY);
        }
        setBrandState(newBrand);
    };

    const logout = () => {
        setBrand(null);
    };

    return (
        <AuthContext.Provider 
            value={{ 
                brand, 
                isAuthenticated: !!brand, 
                isLoading, 
                setBrand, 
                logout 
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
