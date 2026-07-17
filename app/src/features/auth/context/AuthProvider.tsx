import React, { useState } from "react";
import type { AuthBrandResponse } from "@/features/partners";
import { AuthContext, logout } from "@/features/auth";
import { useNavigate } from "react-router-dom";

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
    const navigate = useNavigate();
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

    const handleLogout = async () => {
        await logout();
        setBrand(null);
        navigate("/sign-in");
    };

    return (
        <AuthContext.Provider 
            value={{ 
                brand, 
                isAuthenticated: !!brand, 
                isLoading, 
                setBrand, 
                handleLogout
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
