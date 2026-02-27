import { useState, useEffect, useCallback } from "react";
import type { UserResponse, UserRequest, UserRoleRequest } from "@/types";
import {
  getUsers,
  createUser,
  updateUser,
  updateUserRole,
  deleteUser,
} from "@/api/users";

export function useUsers() {
  const [users, setUsers] = useState<UserResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getUsers();
      setUsers(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Unknown error"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const create = useCallback(async (data: UserRequest) => {
    const user = await createUser(data);
    setUsers((prev) => [...prev, user]);
    return user;
  }, []);

  const update = useCallback(async (id: string, data: UserRequest) => {
    const user = await updateUser(id, data);
    setUsers((prev) => prev.map((u) => (u.id === id ? user : u)));
    return user;
  }, []);

  const updateRole = useCallback(async (id: string, data: UserRoleRequest) => {
    const user = await updateUserRole(id, data);
    setUsers((prev) => prev.map((u) => (u.id === id ? user : u)));
    return user;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteUser(id);
    setUsers((prev) => prev.filter((u) => u.id !== id));
  }, []);

  return {
    users,
    isLoading,
    error,
    refetch: fetchUsers,
    create,
    update,
    updateRole,
    remove,
  };
}
