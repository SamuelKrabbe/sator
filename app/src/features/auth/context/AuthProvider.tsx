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
// Por caminho: a feature history importa código da calculadora, que importa o barrel deste provider.
import { clearLocalHistory } from '@/features/history/storage/historyStorage';

declare const __APP_NAME__: string;

const APP_NAMESPACE = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}`;
const STORAGE_KEY = `${APP_NAMESPACE}:partner_brand`;

// Todo clear abre o IndexedDB, que rejeita com dados do site bloqueados; o logout
// precisa terminar mesmo assim, então a falha é logada em vez de ficar sem tratamento.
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

// Storage bloqueado lança no acesso, e isto roda acima de todo error boundary.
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

// O formulário persistido guarda um id de cultivarStandard, válido só na sessão de
// marca que o buscou. Espelhado aqui para evitar import entre features.
const CALCULATOR_FORM_STORAGE_KEY = "spv-calculator-form";

// Entradas de comparação embutem ids e nomes da marca, então uma sobra vazaria
// para a página de comparação da próxima marca.
const CALCULATOR_COMPARISONS_STORAGE_KEY = "spv-calculator-comparisons";

// useSpvCalculator restaura o card de resultado daqui, então a próxima marca nesta
// aba veria os números da anterior.
const CALCULATOR_RESULT_STORAGE_KEY = "spv-calculator-result";

// Digitado para um cliente da marca anterior e exibido ao lado do resultado da próxima.
const CALCULATOR_AREA_STORAGE_KEY = "spv-calculator-area";

// Aponta uma entrada de histórico da marca anterior; uma sobra a atualizaria a partir da próxima.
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

// Os dois códigos do servidor que encerram a sessão. Ambos são literais mantidos à
// parte — auth.CodePartnerInactive e auth.CodeSessionsRevoked.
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

    // Semeado da marca em cache, então abrir ou recarregar a mesma marca não limpa nada.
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
            setPartner(null);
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
                setPartner(data);
            }
        } catch (err) {
            // A ressincronização que este catch já faz serve também de checagem de desativação.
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
            // Limpa estado derivado, não sincroniza sistema externo.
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

    // Após uma revogação pela equipe o refresh token já está morto; isto poupa a espera. Um logout
    // por sinal: revokedAt só avança, então derrubaria também o próximo login.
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

    // Um cliente offline-first pode passar horas sem requisição, então uma revogação
    // durante esse sono nunca seria sentida. Voltar ao primeiro plano pergunta.
    const [foregroundAt, setForegroundAt] = useState(0);
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === "visible") setForegroundAt(Date.now());
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => document.removeEventListener("visibilitychange", onVisible);
    }, []);

    // getMe é o único que atualiza uma marca em cache no login: a flag de licença, o nome
    // e o logo ficariam congelados pela vida da sessão.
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
                // Offline é o caso comum aqui; a marca em cache continua utilizável.
                console.warn("[AuthProvider] Brand refresh failed:", err);
            }
        })();

        return () => { isMounted = false; };
    }, [brand?.id, brand?.can_sell_brs, refreshAt, foregroundAt, setBrand, clearSession]);

    const handleLogout = async () => {
        try {
            await logout();
        } finally {
            // finally, não sequencial: uma revogação que falha não pode deixar o usuário
            // parecendo logado e sem saída.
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
