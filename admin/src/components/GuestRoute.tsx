import { Navigate, Outlet } from "react-router-dom";
import { isTokenExpired } from "@/lib/auth";

export function GuestRoute() {
    const token = localStorage.getItem("auth_token");
    if (token && !isTokenExpired(token)) {
        return <Navigate to="/" replace />;
    }
    return <Outlet />;
}
