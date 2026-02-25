import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "@/hooks/auth";
import { LoadingSpinner } from "@/components/LoadingSpinner";

export function GuestRoute() {
    const { isAuthenticated, isLoading } = useAuth();
    if (isLoading) return <LoadingSpinner />;
    if (isAuthenticated) return <Navigate to="/" replace />;
    return <Outlet />;
}
