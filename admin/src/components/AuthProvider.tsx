import { useEffect, useState, useCallback, type ReactNode } from "react";
import { getMe } from "@/api/auth";
import { AuthContext, type User } from "@/contexts/auth";
import { useLocation } from "react-router-dom";

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [initialized, setInitialized] = useState(false);
    const location = useLocation();

    const loadUser = useCallback(async () => {
        if (!initialized) setIsLoading(true);
        try {
            const user = await getMe();
            setUser(user);
        } catch {
            setUser(null);
        } finally {
            setIsLoading(false);
            setInitialized(true);
        }
    }, [initialized]);

    useEffect(() => {
        loadUser();
    }, [loadUser, location.pathname]);

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, setUser, refetchUser: loadUser }}>
            {children}
        </AuthContext.Provider>
    );
}
