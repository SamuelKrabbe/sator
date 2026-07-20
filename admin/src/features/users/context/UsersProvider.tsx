import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useEvents } from "@/features/events";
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
  }, [runBackgroundSync]);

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

  return (
    <UsersContext.Provider
      value={{
        users, usersCount: users.length,
        isLoading, error,
        create, update, remove, refetch: runBackgroundSync,
      }}
    >
      {children}
    </UsersContext.Provider>
  );
}
