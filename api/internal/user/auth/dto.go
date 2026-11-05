package userauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type AuthUserResponse struct {
	ID            string                      `json:"id"`
	IsSuperuser   bool                        `json:"is_superuser"`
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

type ForgotPasswordRequest struct {
	Email string `json:"email" validate:"required,email"`
	// AppURL é a origem do próprio chamador, usada no link de reset.
	// Precisa constar em config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Lang é o idioma ativo da UI do admin (pt/en/es). Opcional — vazio ou desconhecido
	// vira "pt".
	Lang string `json:"lang"`
}

type ResetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}
