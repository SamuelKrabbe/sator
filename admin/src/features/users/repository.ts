import * as api from "@/features/users/api";
import * as userCache from "@/features/users/storage/userStorage";

import type {
  CreateUserRequest,
  UpdateUserRequest,
  UserResponse,
} from "@/features/users";

export const UsersRepository = {
  // ==========================================
  // READ OPERATIONS (Local Cache Direct Access)
  // ==========================================

  getCachedUsers: () => userCache.listCachedUsers(),
  getCachedUserByID: (id: string) => userCache.getCachedUserByID(id),

  // ==========================================
  // UNIFIED MUTATIONS (Dual-Writes: API + Cache)
  // ==========================================

  async createUser(data: CreateUserRequest): Promise<UserResponse> {
    const networkItem = await api.createUser(data);
    await userCache.cacheUser(networkItem); // Auto-cache
    return networkItem;
  },

  async updateUser(id: string, data: UpdateUserRequest): Promise<UserResponse> {
    const networkItem = await api.updateUser(id, data);
    await userCache.cacheUser(networkItem); // Auto-cache updates
    return networkItem;
  },

  async deleteUser(id: string): Promise<void> {
    await api.deleteUser(id);
    await userCache.deleteCachedUserByID(id); // Auto-remove from cache
  },

  async promoteUser(id: string): Promise<UserResponse> {
    const networkItem = await api.promoteUser(id);
    await userCache.cacheUser(networkItem); // Auto-cache updates
    return networkItem;
  },

  async demoteUser(id: string): Promise<UserResponse> {
    const networkItem = await api.demoteUser(id);
    await userCache.cacheUser(networkItem); // Auto-cache updates
    return networkItem;
  },

  // ==========================================
  // BACKGROUND SYNCHRONIZATION
  // ==========================================

  async syncUsersWithServer(): Promise<UserResponse[]> {
    const users = await api.getUsers();

    await userCache.deleteCachedUsers();
    if (users.length > 0) {
      await userCache.cacheUsers(users);
    }

    return users;
  },
};
