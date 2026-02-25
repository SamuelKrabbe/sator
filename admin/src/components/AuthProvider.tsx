import { useEffect, useState, type ReactNode } from "react";
import { getMe } from "@/api/auth";
import { AuthContext, type User } from "@/contexts/auth";

export function AuthProvider({ children }: { children: ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        async function loadUser() {
            try {
                const data = await getMe();
                setUser(data);
            } catch {
                setUser(null);
            } finally {
                setIsLoading(false);
            }
        }
        loadUser();
    }, []);

    return (
        <AuthContext.Provider value={{ user, isAuthenticated: !!user, isLoading, setUser }}>
            {children}
        </AuthContext.Provider>
    );
}
