import { useEffect, useState, useCallback, type ReactNode } from "react";
import { AuthContext } from "@/features/auth";

export function AuthProvider({ children }: { children: ReactNode }) {
    const [isLoading, setIsLoading] = useState(true);

    const loadUser = useCallback(async () => {
        try {
            setUser(user);
            setUserIsOwner(user?.is_owner ?? false)
        } catch {
            setUser(null);
            setUserIsOwner(false);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadUser();
    }, [loadUser]);

    return (
        <AuthContext.Provider value={{ isAuthenticated: !!user, isLoading }}>
            {children}
        </AuthContext.Provider>
    );
}
