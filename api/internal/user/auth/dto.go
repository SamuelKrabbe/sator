package userauth

import "time"

type RegisterUserRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AuthUserResponse struct {
	ID        string    `json:"id"`
	IsOwner   bool      `json:"is_owner"`
	Name      *string   `json:"name,omitempty"`
	Email     string    `json:"email"`
	AvatarUrl *string   `json:"avatar_url,omitempty"`
	CreatedAt time.Time `json:"created_at"`
}

type AcceptInviteRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}
