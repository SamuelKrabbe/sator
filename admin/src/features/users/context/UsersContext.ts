import { createContext, useContext } from "react";
import type {
  UserResponse,
  CreateUserRequest,
  UpdateUserRequest,
} from "@/features/users";

interface UsersContextType {
  // Users State
  users: UserResponse[];
  usersCount: number;

  // Global Domain State
  isLoading: boolean;
  error: Error | string | null;

  // User Mutations
  create: (data: CreateUserRequest) => Promise<UserResponse>;
  update: (id: string, data: UpdateUserRequest) => Promise<UserResponse>;
  remove: (id: string) => Promise<void>;
  promote: (id: string) => Promise<UserResponse>;
  demote: (id: string) => Promise<UserResponse>;
  refetch: () => Promise<void>;
}

export const UsersContext = createContext<UsersContextType>({
  users: [],
  usersCount: 0,
  isLoading: true,
  error: null,

  // Placeholder stubs for mutations
  create: async () => { throw new Error("UsersProvider not mounted"); },
  update: async () => { throw new Error("UsersProvider not mounted"); },
  remove: async () => {},
  promote: async () => { throw new Error("UsersProvider not mounted"); },
  demote: async () => { throw new Error("UsersProvider not mounted"); },
  refetch: async () => {},
});

export const useUsers = () => useContext(UsersContext);
