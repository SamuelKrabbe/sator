import * as api from "@/features/users/api";
import * as userCache from "@/features/users/storage/userStorage";

import type {
  CreateUserRequest,
  UpdateUserRequest,
  UserResponse,
} from "@/features/users";

export const UsersRepository = {
  getCachedUsers: () => userCache.listCachedUsers(),
  getCachedUserByID: (id: string) => userCache.getCachedUserByID(id),

  async createUser(data: CreateUserRequest): Promise<UserResponse> {
    const networkItem = await api.createUser(data);
    await userCache.cacheUser(networkItem);
    return networkItem;
  },

  async resendInvite(id: string): Promise<UserResponse> {
    const networkItem = await api.resendInvite(id);
    await userCache.cacheUser(networkItem);
    return networkItem;
  },

  async updateUser(id: string, data: UpdateUserRequest): Promise<UserResponse> {
    const networkItem = await api.updateUser(id, data);
    await userCache.cacheUser(networkItem);
    return networkItem;
  },

  async deleteUser(id: string): Promise<void> {
    await api.deleteUser(id);
    await userCache.deleteCachedUserByID(id);
  },

  async promoteUser(id: string): Promise<UserResponse> {
    const networkItem = await api.promoteUser(id);
    await userCache.cacheUser(networkItem);
    return networkItem;
  },

  async demoteUser(id: string): Promise<UserResponse> {
    const networkItem = await api.demoteUser(id);
    await userCache.cacheUser(networkItem);
    return networkItem;
  },

  async syncUsersWithServer(): Promise<UserResponse[]> {
    const users = await api.getUsers();

    await userCache.replaceCachedUsers(users);

    return users;
  },
};
