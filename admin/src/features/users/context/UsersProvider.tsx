import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
import { useAuth } from "@/features/auth";
import {
  type UserResponse,
  type CreateUserRequest,
  type UpdateUserRequest,
  UsersContext,
  UsersRepository
} from "@/features/users";

export function UsersProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<UserResponse[]>([]);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | string | null>(null);
  const { lastEvent } = useEvents();
  const { isAuthenticated } = useAuth();

  // Unified background sync trigger
  const runBackgroundSync = useCallback(async () => {
    try {
      const updatedUsers = await UsersRepository.syncUsersWithServer();
      setUsers(updatedUsers);
      setError(null);
    } catch (err) {
      console.error("[UsersProvider] Sync failed background task", err);
      setError(err instanceof Error ? err : "Falha ao sincronizar usuários.");
    }
  }, []);

  // Initial Bootstrap Lifecycle
  useEffect(() => {
    // Runs again once login completes: mounted once at app root, so without this
    // guard+dependency the first (pre-login) fetch's 401 would stick forever, since
    // sign-in is a client-side nav that never remounts this provider.
    if (!isAuthenticated) return;

    let isMounted = true;

    const boot = async () => {
      setIsLoading(true);
      // Load local cache instantly for instantaneous rendering
      const cached = await UsersRepository.getCachedUsers();
      if (isMounted && cached.length > 0) {
        setUsers(cached);
        setIsLoading(false);
      }

      // Perform silent background update
      await runBackgroundSync();
      if (isMounted) setIsLoading(false);
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, isAuthenticated]);

  // Real-time Update Lifecycle (SSE Listener)
  useEffect(() => {
    if (!lastEvent) return;

    if (lastEvent.entity === "users") {
      // Same fire-and-forget background sync pattern as CultivarsProvider/PartnersProvider;
      // the linter's set-state-in-effect heuristic flags this shape here but not there.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void runBackgroundSync();
    }
  }, [lastEvent, runBackgroundSync]);

  // API Call abstractions mapped directly into context values
  const create = async (data: CreateUserRequest) => {
    const fresh = await UsersRepository.createUser(data);
    setUsers(prev => [...prev, fresh]);
    return fresh;
  };

  const update = async (id: string, data: UpdateUserRequest) => {
    const updated = await UsersRepository.updateUser(id, data);
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    return updated;
  };

  const remove = async (id: string) => {
    await UsersRepository.deleteUser(id);
    setUsers(prev => prev.filter(u => u.id !== id));
  };

  const promote = async (id: string) => {
    const updated = await UsersRepository.promoteUser(id);
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    return updated;
  };

  const demote = async (id: string) => {
    const updated = await UsersRepository.demoteUser(id);
    setUsers(prev => prev.map(u => u.id === id ? updated : u));
    return updated;
  };

  return (
    <UsersContext.Provider
      value={{
        users, usersCount: users.length,
        isLoading, error,
        create, update, remove, promote, demote, refetch: runBackgroundSync,
      }}
    >
      {children}
    </UsersContext.Provider>
  );
}
