import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext, logout } from "@/features/auth";
import { useEvents } from "@/features/events";
import { ApiError } from "@/lib/api";
import {
    type AuthBrandResponse,
    type PartnerResponse,
    getPartnerByID,
    getCachedPartnerByID,
    savePartner,
    deletePartner
} from "@/features/partners";
import { deleteAllStandards, deleteAllBrsStandards } from "@/features/standards";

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

// Same class of stale-session-data bug as the IndexedDB standards store
// cleared below: useSpvCalculator persists the last-selected form (including
// cultivarStandard, a standard id only meaningful within the brand session
// that fetched it) to sessionStorage under this key so it survives Android's
// aggressive tab reloads. Not imported from features/calculator to avoid a
// cross-feature dependency for one field — this is a self-contained mirror
// of its FORM_STORAGE_KEY.
const CALCULATOR_FORM_STORAGE_KEY = "spv-calculator-form";

// Same rationale as CALCULATOR_FORM_STORAGE_KEY above: each comparison entry
// embeds a cultivarStandard id plus resolved cultivar/standard display names
// scoped to the brand session that built them, so a leftover entry would
// leak into the next brand's /comparison page. Mirrors useSpvCalculator's
// COMPARISONS_STORAGE_KEY.
const CALCULATOR_COMPARISONS_STORAGE_KEY = "spv-calculator-comparisons";

function clearCultivarStandardFromSession(): void {
    try {
        const raw = sessionStorage.getItem(CALCULATOR_FORM_STORAGE_KEY);
        if (!raw) return;
        const form = JSON.parse(raw);
        delete form.cultivarStandard;
        sessionStorage.setItem(CALCULATOR_FORM_STORAGE_KEY, JSON.stringify(form));
    } catch {
        sessionStorage.removeItem(CALCULATOR_FORM_STORAGE_KEY);
    }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const navigate = useNavigate();
    const [brand, setBrandState] = useState<AuthBrandResponse | null>(() => getCachedBrand());
    const [partner, setPartner] = useState<PartnerResponse | null>(null);
    const [isLoading] = useState<boolean>(false);
    const { lastEvent } = useEvents();

    const clearSession = useCallback((reason?: "partner_inactive") => {
        setBrand(null);
        void deleteAllStandards();
        void deleteAllBrsStandards();
        clearCultivarStandardFromSession();
        sessionStorage.removeItem(CALCULATOR_COMPARISONS_STORAGE_KEY);
        navigate("/sign-in", reason ? { state: { reason } } : undefined);
    }, [navigate]);

    const syncPartnerToDB = useCallback(async (partnerId: string) => {
        try {
            const data = await getPartnerByID(partnerId);
            if (data && data.id) {
                await deletePartner(data.id);
                await savePartner(data);
                setPartner(data); // Update live state with fresh server data
            }
        } catch (err) {
            // A deactivated partner's brand loses access everywhere, so the
            // re-sync this catch already ran on every `partners` SSE event
            // doubles as the deactivation check — no new endpoint needed.
            if (err instanceof ApiError && err.code === "partner_inactive") {
                clearSession("partner_inactive");
                return;
            }
            console.error("[AuthProvider] Failed to background-sync partner:", err);
        }
    }, [clearSession]);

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
            const cached = await getCachedPartnerByID(brand.partner_id!);
            if (isMounted && cached) {
                setPartner(cached);
            }
            await syncPartnerToDB(brand.partner_id!);
        };

        void loadPartner();

        return () => { isMounted = false; };
    }, [brand?.partner_id, syncPartnerToDB]);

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
        try {
            await logout();
        } finally {
            // finally, not sequential: a failed revoke must not strand the
            // user looking signed in with no way out.
            clearSession();
        }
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
