import { useState, useEffect, useCallback, type ReactNode } from "react";
import { SSE_ENTITIES, useEntitySync } from "@/features/events";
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
  const { isAuthenticated } = useAuth();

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

  useEffect(() => {
    // Roda de novo quando o login termina: entrar é navegação no cliente, então este provider da
    // raiz nunca remonta e o 401 anterior ao login ficaria.
    if (!isAuthenticated) return;

    let isMounted = true;

    const boot = async () => {
      setIsLoading(true);
      const cached = await UsersRepository.getCachedUsers();
      if (isMounted && cached.length > 0) {
        setUsers(cached);
        setIsLoading(false);
      }

      await runBackgroundSync();
      if (isMounted) setIsLoading(false);
    };

    void boot();
    return () => { isMounted = false; };
  }, [runBackgroundSync, isAuthenticated]);

  // Sincronização em segundo plano sem espera, como nos providers irmãos.
  useEntitySync(SSE_ENTITIES.users, () => {
    void runBackgroundSync();
  });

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

  const resendInvite = async (id: string) => {
    const updated = await UsersRepository.resendInvite(id);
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
        create, update, resendInvite, remove, promote, demote, refetch: runBackgroundSync,
      }}
    >
      {children}
    </UsersContext.Provider>
  );
}
