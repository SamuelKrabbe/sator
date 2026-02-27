export interface UserResponse {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

export interface UserRequest {
  name?: string;
  email: string;
  password?: string;
  role?: string;
}

export interface UserRoleRequest {
  role: "admin" | "user";
}
