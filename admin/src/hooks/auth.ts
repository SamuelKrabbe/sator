import { useEffect, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE;

export function useAuth() {
  const [state, setState] = useState({ isAuthenticated: false, isLoading: true });

  useEffect(() => {
    fetch(`${API_BASE}/auth/me`, { credentials: "include" })
      .then(res => setState({ isAuthenticated: res.ok, isLoading: false }))
      .catch(() => setState({ isAuthenticated: false, isLoading: false }));
  }, []);

  return state;
}
