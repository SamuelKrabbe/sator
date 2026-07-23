import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext, logout } from "@/features/auth";
import { useEvents } from "@/features/events";
import {
    type AuthBrandResponse,
    type PartnerResponse,
    getPartnerByID,
    getCachedPartnerByID,
    savePartner,
    deletePartner
} from "@/features/partners";

declare const __APP_NAME__: string;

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
    const [partner, setPartner] = useState<PartnerResponse | null>(null);
    const [isLoading] = useState<boolean>(false);
    const { lastEvent } = useEvents();

    // 1. PURE BACKGROUND SYNC: Fetches partner from API and dumps to IndexedDB
    const syncPartnerToDB = useCallback(async (partnerId: string) => {
        try {
            const data = await getPartnerByID(partnerId);
            if (data && data.id) {
                await deletePartner(data.id);
                await savePartner(data);
                setPartner(data); // Update live state with fresh server data
            }
        } catch (err) {
            console.error("[AuthProvider] Failed to background-sync partner:", err);
        }
    }, []);

    // 2. EAGER BOOTSTRAP: When brand changes/loads, read partner from DB immediately
    useEffect(() => {
        if (!brand?.partner_id) {
            // Clearing derived state when the brand loses its partner, not syncing
            // from an external system — same shape allowed elsewhere (e.g. admin's providers).
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setPartner(null);
            return;
        }

        let isMounted = true;

        const loadPartner = async () => {
            // Instant load from IndexedDB
            const cached = await getCachedPartnerByID(brand.partner_id!);
            if (isMounted && cached) {
                setPartner(cached);
            }
            // Silent network sync in the background
            await syncPartnerToDB(brand.partner_id!);
        };

        void loadPartner();

        return () => { isMounted = false; };
    }, [brand?.partner_id, syncPartnerToDB]);

    // 3. SSE LISTENER: Re-syncs the cached partner when it changes server-side
    useEffect(() => {
        if (!lastEvent || lastEvent.entity !== "partners") return;
        if (!brand?.partner_id) return;
        // Reacting to an external system (SSE) update — setState happens
        // asynchronously inside syncPartnerToDB after the network call resolves.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void syncPartnerToDB(brand.partner_id);
    }, [lastEvent, brand?.partner_id, syncPartnerToDB]);

    const setBrand = (newBrand: AuthBrandResponse | null) => {
        if (newBrand) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(newBrand));
        } else {
            localStorage.removeItem(STORAGE_KEY);
            setPartner(null); // Clear partner when brand is removed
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
                partner,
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
