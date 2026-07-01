import { useAuth } from "@/features/auth/context";
import { Navigate, Outlet } from "react-router-dom";
import { LoadingSpinner } from "@/components/common";

const PUBLIC_REDIRECT = "/sign-in";

export function ProtectedRoute() {
    const { isAuthenticated, isLoading } = useAuth();
    if (isLoading) return <LoadingSpinner />;
    if (!isAuthenticated) return <Navigate to={PUBLIC_REDIRECT} replace />;
    return <Outlet />;
}
