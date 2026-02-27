import { useEffect, useState, useCallback, type ReactNode } from "react";
import { getMe } from "@/api/auth";
import { AuthContext, type User } from "@/contexts/auth";

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const loadUser = useCallback(async () => {
        try {
            const data = await getMe();
            setUser(data);
        } catch {
            setUser(null);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadUser();
    }, [loadUser]);

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, setUser, refetchUser: loadUser }}>
            {children}
        </AuthContext.Provider>
    );
}
