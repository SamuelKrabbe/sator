import { useState, useEffect, useCallback } from "react";
import type { UserResponse, CreateUserRequest, UpdateUserRequest } from "@/types";
import {
  createUser,
  updateUser,
  deleteUser,
  getUsersIncludeDeleted,
  getUsers
} from "@/api/users";

export function useUsers() {
  const [users, setUsers] = useState<UserResponse[]>([]);
  const [usersIncludeDeleted, setUsersIncludeDeleted] = useState<UserResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getUsers();
      setUsers(data);
      const dataIncludeDeleted = await getUsersIncludeDeleted();
      setUsersIncludeDeleted(dataIncludeDeleted);
    } catch (err) {
      setError(err instanceof Error ? err : new Error("Unknown error"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const create = useCallback(async (data: CreateUserRequest) => {
    const user = await createUser(data);
    setUsers((prev) => [...prev, user]);
    return user;
  }, []);

  const update = useCallback(async (id: string, data: UpdateUserRequest) => {
    const user = await updateUser(id, data);
    setUsers((prev) => prev.map((u) => (u.id === id ? user : u)));
    return user;
  }, []);

  const remove = useCallback(async (id: string) => {
    await deleteUser(id);
    setUsers((prev) => prev.filter((u) => u.id !== id));
  }, []);

  return {
    users,
    usersIncludeDeleted,
    isLoading,
    error,
    refetch: fetchUsers,
    create,
    update,
    remove,
  };
}
