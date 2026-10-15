import type { ImageSummary } from "@/features/images";

export interface UserResponse {
  id: string;
  is_superuser: boolean;
  name?: string | null;
  email: string;
  avatar_image_id?: string | null;
  avatar_image?: ImageSummary;
  created_at: string;
  pending: boolean;
  // Only present on the create-invite response - whether the invite email
  // was actually delivered (SMTP failures don't block user creation).
  emailSent?: boolean;
}

export interface AuthUserResponse {
  id: string;
  is_superuser: boolean;
  name?: string | null;
  email: string;
  avatar_image_id?: string | null;
  avatar_image?: ImageSummary;
  created_at: string;
}

export interface CreateUserRequest {
  email: string;
}

export interface UpdateUserRequest {
  name?: string | null;
  email?: string | null;
  password?: string | null;
  current_password?: string | null;
  avatar?: File;
  remove_avatar?: boolean;
}
