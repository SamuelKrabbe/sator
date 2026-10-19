import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext, getMe, logout } from "@/features/auth";
import { type SessionEndReason, SSE_ENTITIES, clearLastEvent, useEntitySync, useEvents } from "@/features/events";
import { ApiError } from "@/lib/api";
import {
    type AuthBrandResponse,
    type PartnerResponse,
    getPartnerByID,
    getCachedPartnerByID,
    replacePartners
} from "@/features/partners";
import { deleteAllStandards, deleteAllBrsStandards } from "@/features/standards";
import { deleteCachedBrsBrand } from "@/features/brs";
import { deleteAllLogos } from '@/features/images/storage/logoCache';
import { clearImageCache } from '@/lib/imageCache';
import { clearApiCache } from '@/lib/apiCache';
import { removeSession } from '@/lib/sessionStore';
import { clearSyncStamps } from '@/lib/syncStamps';
// By path: the history feature imports calculator code, which imports this provider's barrel.
import { clearLocalHistory } from '@/features/history/storage/historyStorage';

declare const __APP_NAME__: string;

const APP_NAMESPACE = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}`;
const STORAGE_KEY = `${APP_NAMESPACE}:partner_brand`;

// Every clear opens IndexedDB, which rejects under blocked site data; sign-out must
// still finish, so a failed clear is logged rather than left unhandled.
function warnOnFailure(what: string, pending: Promise<void>): void {
    pending.catch((err) => console.warn(`[AuthProvider] ${what} failed:`, err));
}

function removeCachedBrand(): void {
    try {
        localStorage.removeItem(STORAGE_KEY);
    } catch (err) {
        console.warn("[AuthProvider] Could not clear the cached brand:", err);
    }
}

// Blocked storage throws on access, and this runs above every error boundary.
function getCachedBrand(): AuthBrandResponse | null {
    let saved: string | null;
    try {
        saved = localStorage.getItem(STORAGE_KEY);
    } catch (err) {
        console.warn("[AuthProvider] Could not read the cached brand:", err);
        return null;
    }
    if (!saved) return null;
    try {
        return JSON.parse(saved);
    } catch (err) {
        console.warn("[AuthProvider] Discarding an unreadable cached brand:", err);
        removeCachedBrand();
        return null;
    }
}

// The persisted form holds a cultivarStandard id, meaningful only inside the brand
// session that fetched it. Mirrored here to avoid a cross-feature import.
const CALCULATOR_FORM_STORAGE_KEY = "spv-calculator-form";

// Comparison entries embed brand-scoped ids and names, so a leftover would leak
// into the next brand's comparison page.
const CALCULATOR_COMPARISONS_STORAGE_KEY = "spv-calculator-comparisons";

// useSpvCalculator restores the result card from here, so the next brand in this tab
// would see the previous one's numbers.
const CALCULATOR_RESULT_STORAGE_KEY = "spv-calculator-result";

// Typed for a client of the previous brand, and shown beside the next brand's result.
const CALCULATOR_AREA_STORAGE_KEY = "spv-calculator-area";

// Names a history entry of the previous brand; a survivor would update that entry from the next one.
const CALCULATOR_HISTORY_SESSION_STORAGE_KEY = "spv-calculator-history-session";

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

// The two server codes that mean this session is over. Both are separately
// maintained literals — auth.CodePartnerInactive and auth.CodeSessionsRevoked.
function sessionEndingReason(err: unknown): SessionEndReason | null {
    if (!(err instanceof ApiError)) return null;
    if (err.code === "partner_inactive") return "partner_inactive";
    if (err.code === "sessions_revoked") return "sessions_revoked";
    return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const navigate = useNavigate();
    const [brand, setBrandState] = useState<AuthBrandResponse | null>(() => getCachedBrand());
    const [partner, setPartner] = useState<PartnerResponse | null>(null);
    const [isLoading] = useState<boolean>(false);
    const { revokedAt, revokeReason, refreshAt, bindSession } = useEvents();

    useEffect(() => bindSession(brand?.id ?? null), [brand?.id, bindSession]);

    // Seeded from the cached brand, so a launch or a refresh of the same brand sweeps nothing.
    const brandIdRef = useRef(brand?.id ?? null);

    const setBrand = useCallback((newBrand: AuthBrandResponse | null) => {
        if (newBrand && newBrand.id !== brandIdRef.current) clearApiCache();
        brandIdRef.current = newBrand?.id ?? null;
        if (newBrand) {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(newBrand));
            } catch (err) {
                console.warn("[AuthProvider] Could not cache the brand:", err);
            }
        } else {
            removeCachedBrand();
            setPartner(null); // Clear partner when brand is removed
        }
        setBrandState(newBrand);
    }, []);

    const clearSession = useCallback((reason?: SessionEndReason) => {
        setBrand(null);
        warnOnFailure("deleteAllStandards", deleteAllStandards());
        warnOnFailure("deleteAllBrsStandards", deleteAllBrsStandards());
        warnOnFailure("deleteCachedBrsBrand", deleteCachedBrsBrand());
        warnOnFailure("deleteAllLogos", deleteAllLogos());
        clearCultivarStandardFromSession();
        removeSession(CALCULATOR_COMPARISONS_STORAGE_KEY);
        removeSession(CALCULATOR_RESULT_STORAGE_KEY);
        removeSession(CALCULATOR_AREA_STORAGE_KEY);
        removeSession(CALCULATOR_HISTORY_SESSION_STORAGE_KEY);
        warnOnFailure("clearLocalHistory", clearLocalHistory());
        clearSyncStamps();
        clearApiCache();
        warnOnFailure("clearLastEvent", clearLastEvent());
        navigate("/sign-in", reason ? { state: { reason } } : undefined);
    }, [navigate, setBrand]);

    const syncPartnerToDB = useCallback(async (partnerId: string) => {
        try {
            const data = await getPartnerByID(partnerId);
            if (data && data.id) {
                await replacePartners([data]);
                setPartner(data); // Update live state with fresh server data
            }
        } catch (err) {
            // The re-sync this catch already runs doubles as the deactivation check.
            const reason = sessionEndingReason(err);
            if (reason) {
                clearSession(reason);
                return;
            }
            console.error("[AuthProvider] Failed to background-sync partner:", err);
        }
    }, [clearSession]);

    useEffect(() => {
        if (!brand?.partner_id) {
            // Clearing derived state, not syncing an external system.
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

    // After a staff revoke the refresh token is already dead; this spares the wait. One sign-out
    // per signal: revokedAt only moves forward, so it would tear down the next sign-in too.
    const handledRevokeRef = useRef(0);
    useEffect(() => {
        if (!revokedAt || revokedAt === handledRevokeRef.current) return;
        handledRevokeRef.current = revokedAt;
        if (!brand) return;
        clearSession(revokeReason ?? "sessions_revoked");
    }, [revokedAt, revokeReason, brand, clearSession]);

    useEntitySync(SSE_ENTITIES.partners, () => {
        if (!brand?.partner_id) return;
        void syncPartnerToDB(brand.partner_id);
    });

    // An offline-first client can sit for hours issuing no request, so a revoke it
    // slept through would never be felt. Coming back to the foreground asks.
    const [foregroundAt, setForegroundAt] = useState(0);
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === "visible") setForegroundAt(Date.now());
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => document.removeEventListener("visibilitychange", onVisible);
    }, []);

    // getMe is the only thing that updates a brand cached at login: the licence
    // flag, the name and the logo would otherwise be frozen for the session's life.
    useEffect(() => {
        if (!brand?.id) return;
        const cachedLicence = brand.can_sell_brs;

        let isMounted = true;
        void (async () => {
            try {
                const fresh = await getMe();
                if (!isMounted) return;
                if (!fresh) {
                    clearSession("session_expired");
                    return;
                }
                if (fresh.can_sell_brs !== cachedLicence) void deleteCachedBrsBrand();
                setBrand(fresh);
            } catch (err) {
                const reason = sessionEndingReason(err);
                if (reason) {
                    clearSession(reason);
                    return;
                }
                // Offline is the common case here; the cached brand stays usable.
                console.warn("[AuthProvider] Brand refresh failed:", err);
            }
        })();

        return () => { isMounted = false; };
    }, [brand?.id, brand?.can_sell_brs, refreshAt, foregroundAt, setBrand, clearSession]);

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            // finally, not sequential: a failed revoke must not strand the
            // user looking signed in with no way out.
            clearSession();
            clearImageCache();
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
