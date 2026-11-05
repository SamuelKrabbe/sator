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

// UserInviteResendRequest tem os mesmos campos de origem e idioma do create, para o link do email.
type UserInviteResendRequest struct {
	AppURL string `json:"appURL" validate:"required,httpurl"`
	Lang   string `json:"lang"`
}

type UserCreateRequest struct {
	Email string `json:"email"`
	// AppURL é a origem do próprio chamador, usada no link do convite em vez de uma fixa.
	// Precisa constar em config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Lang escolhe o texto do email de convite; emailtext cai em pt quando vazio.
	Lang string `json:"lang"`
}

type UserUpdateRequest struct {
	Name            *string `json:"name"`
	Email           *string `json:"email"`
	Password        *string `json:"password"  validate:"omitempty,min=8"`
	CurrentPassword *string `json:"current_password"`
	RemoveAvatar    bool    `json:"remove_avatar"`
}
