package userauth

import "time"

type RegisterUserRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AvatarImageResponse struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

type AuthUserResponse struct {
	ID          string               `json:"id"`
	IsOwner     bool                 `json:"is_owner"`
	Name        *string              `json:"name,omitempty"`
	Email       string               `json:"email"`
	AvatarImage *AvatarImageResponse `json:"avatar_image,omitempty"`
	CreatedAt   time.Time            `json:"created_at"`
}

type AcceptInviteRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}
