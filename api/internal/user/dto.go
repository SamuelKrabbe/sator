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

type UserCreateRequest struct {
	Email string `json:"email"`
	// AppURL is the caller's own origin (e.g. https://admin.example.com.br),
	// used to build the invite link instead of a hardcoded server-side URL.
	// Must match an entry in config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Lang is the admin caller's active UI language (pt/en/es), used to pick
	// the invite email's copy. Optional — emailtext.Invite defaults to "pt"
	// on empty/unrecognized values.
	Lang string `json:"lang"`
}

type UserUpdateRequest struct {
	Name         *string `json:"name"`
	Email        *string `json:"email"`
	Password     *string `json:"password"  validate:"omitempty,min=8"`
	RemoveAvatar bool    `json:"remove_avatar"`
}
