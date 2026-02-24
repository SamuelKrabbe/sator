import { useEffect, useState } from "react";

const API_BASE = "http://localhost:8080/api/v1";

interface AuthResponse {
  auth_token: string;
}

interface LoginPayload {
  email: string;
  password: string;
}

interface RegisterPayload {
  email: string;
  password: string;
  role: string;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Erro desconhecido" }));
    throw new Error(error.message ?? "Erro na requisição");
  }
  return res.json();
}

export async function login(payload: LoginPayload): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handleResponse<AuthResponse>(res);
}

export async function register(payload: RegisterPayload): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  return handleResponse<AuthResponse>(res);
}

export async function logout(): Promise<void> {
  await fetch(`${API_BASE}/auth/logout`, {
    method: "POST",
    credentials: "include",
  });
}

export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  try {
    const [, payload] = token.split(".");
    const { exp } = JSON.parse(atob(payload));
    return !exp || exp < Math.floor(Date.now() / 1000);
  } catch {
    return true;
  }
}

export function useAuth() {
  const [state, setState] = useState({ isAuthenticated: false, isLoading: true });

  useEffect(() => {
    fetch(`"${API_BASE}/auth/me"`, { credentials: "include" })
      .then(res => setState({ isAuthenticated: res.ok, isLoading: false }))
      .catch(() => setState({ isAuthenticated: false, isLoading: false }));
  }, []);

  return state;
}
