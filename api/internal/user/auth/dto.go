package userauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type RegisterUserRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AuthUserResponse struct {
	ID            string                      `json:"id"`
	IsOwner       bool                        `json:"is_owner"`
	Name          *string                     `json:"name,omitempty"`
	Email         string                      `json:"email"`
	AvatarImageID *string                     `json:"avatar_image_id,omitempty"`
	AvatarImage   *image.ImageSummaryResponse `json:"avatar_image,omitempty"`
	CreatedAt     time.Time                   `json:"created_at"`
}

type AcceptInviteRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}
