export interface UserResponse {
  id: string;
  is_owner: boolean;
  name?: string | null;
  email: string;
  avatar_url?: string | null;
  created_at: string;
  pending: boolean;
}

export interface AuthUserResponse {
  id: string;
  is_owner: boolean;
  name?: string | null;
  email: string;
  avatar_url?: string | null;
  created_at: string;
}

export interface CreateUserRequest {
  email: string;
}

export interface UpdateUserRequest {
  name?: string | null;
  email?: string | null;
  password?: string | null;
  avatar_url?: string | null;
}
