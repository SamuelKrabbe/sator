import { useEffect, useState, useCallback, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getMe, AuthContext, logout } from "@/features/auth";
import { type AuthUserResponse } from "@/features/users";
import { clearImageCache } from "@/lib/imageCache";

declare const __APP_NAME__: string;

const APP_NAMESPACE = `@${__APP_NAME__.toLowerCase().replace(/\s+/g, '_')}`;
const STORAGE_KEY = `${APP_NAMESPACE}:user`;

function getCachedUser(): AuthUserResponse | null {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        return saved ? JSON.parse(saved) : null;
    } catch {
        localStorage.removeItem(STORAGE_KEY);
        return null;
    }
}

export function AuthProvider({ children }: { children: ReactNode }) {
    const navigate = useNavigate();
    const [user, setUserState] = useState<AuthUserResponse | null>(() => getCachedUser());
    
    const [userIsSuperuser, setUserIsSuperuser] = useState<boolean>(() => {
        const cached = getCachedUser();
        return cached?.is_superuser ?? false;
    });

    const [isLoading, setIsLoading] = useState<boolean>(() => !getCachedUser());
    const location = useLocation();

    const handleSetUser = useCallback((newUser: AuthUserResponse | null) => {
        if (newUser) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
        } else {
            localStorage.removeItem(STORAGE_KEY);
        }
        setUserState(newUser);
        setUserIsSuperuser(newUser?.is_superuser ?? false);
    }, []);

    const handleLogout = async () => {
        await logout();
        handleSetUser(null);
        clearImageCache();
        navigate("/sign-in");
    };

    const loadUser = useCallback(async () => {
        try {
            const userData = await getMe();
            handleSetUser(userData);
        } catch {
            // If the token is invalid/expired, wipe the cache and log out
            handleSetUser(null);
        } finally {
            setIsLoading(false);
        }
    }, [handleSetUser]);

    useEffect(() => {
        loadUser();
    }, [loadUser, location.pathname]);

    return (
        <AuthContext.Provider
            value={{
                user,
                userIsSuperuser,
                isAuthenticated: !!user,
                isLoading,
                handleLogout,
                setUser: handleSetUser,
                refetchUser: loadUser
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
