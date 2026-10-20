package user

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type UserResponse struct {
	ID            string                      `json:"id"`
	IsSuperuser   bool                        `json:"is_superuser"`
	Name          *string                     `json:"name,omitempty"`
	Email         string                      `json:"email"`
	AvatarImageID *string                     `json:"avatar_image_id,omitempty"`
	AvatarImage   *image.ImageSummaryResponse `json:"avatar_image,omitempty"`
	CreatedAt     string                      `json:"created_at"`
	Pending       bool                        `json:"pending"`
}

type UserInviteResponse struct {
	UserResponse
	EmailSent bool `json:"emailSent"`
}

// Same origin and language fields as the create request, for the link in the mail.
type UserInviteResendRequest struct {
	AppURL string `json:"appURL" validate:"required,httpurl"`
	Lang   string `json:"lang"`
}

type UserCreateRequest struct {
	Email string `json:"email"`
	// The caller's own origin, used to build the invite link instead of a hardcoded
	// one. Must match an entry in config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Picks the invite email's copy; emailtext falls back to pt when empty.
	Lang string `json:"lang"`
}

type UserUpdateRequest struct {
	Name            *string `json:"name"`
	Email           *string `json:"email"`
	Password        *string `json:"password"  validate:"omitempty,min=8"`
	CurrentPassword *string `json:"current_password"`
	RemoveAvatar    bool    `json:"remove_avatar"`
}
