import { useEffect, useState, useCallback, type ReactNode } from "react";
import { getMe } from "@/features/auth/api";
import { AuthContext } from "@/features/auth/context";
import { useLocation } from "react-router-dom";
import type { UserResponse } from "@/features/users/types";

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<UserResponse | null>(null);
    const [userIsOwner, setUserIsOwner] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const location = useLocation();

    const loadUser = useCallback(async () => {
        try {
            const user = await getMe();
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
    }, [loadUser, location.pathname]);

    return (
        <AuthContext.Provider value={{ user, userIsOwner, isAuthenticated: !!user, isLoading, setUser, refetchUser: loadUser }}>
            {children}
        </AuthContext.Provider>
    );
}
