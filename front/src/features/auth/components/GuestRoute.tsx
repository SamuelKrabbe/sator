import { Navigate, Outlet } from "react-router-dom";
import { LoadingSpinner } from "@/components/common";
import { useAuth } from "@/features/auth";

export function GuestRoute() {
    const { isAuthenticated, isLoading } = useAuth();
    if (isLoading) return <LoadingSpinner />;
    if (isAuthenticated) return <Navigate to="/partners" replace />;
    return <Outlet />;
}
