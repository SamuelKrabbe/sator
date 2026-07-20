package user

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type UserResponse struct {
	ID            string                      `json:"id"`
	Name          *string                     `json:"name,omitempty"`
	Email         string                      `json:"email"`
	AvatarImageID *string                     `json:"avatar_image_id,omitempty"`
	AvatarImage   *image.ImageSummaryResponse `json:"avatar_image,omitempty"`
	CreatedAt     string                      `json:"created_at"`
	Pending       bool                        `json:"pending"`
}

type UserCreateRequest struct {
	Email string `json:"email"`
}

type UserUpdateRequest struct {
	Name         *string `json:"name"`
	Email        *string `json:"email"`
	Password     *string `json:"password"  validate:"omitempty,min=8"`
	RemoveAvatar bool    `json:"remove_avatar"`
}
