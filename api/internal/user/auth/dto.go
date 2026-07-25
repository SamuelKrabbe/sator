package userauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type AuthUserResponse struct {
	ID                  string                      `json:"id"`
	IsOwner             bool                        `json:"is_owner"`
	OwnershipAckPending bool                        `json:"ownership_ack_pending"`
	Name                *string                     `json:"name,omitempty"`
	Email               string                      `json:"email"`
	AvatarImageID       *string                     `json:"avatar_image_id,omitempty"`
	AvatarImage         *image.ImageSummaryResponse `json:"avatar_image,omitempty"`
	CreatedAt           time.Time                   `json:"created_at"`
}

type AcceptInviteRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}

type ForgotPasswordRequest struct {
	Email string `json:"email" validate:"required,email"`
	// AppURL is the caller's own origin, used to build the reset link.
	// Must match an entry in config.AllowedInviteOrigins.
	AppURL string `json:"appURL" validate:"required,httpurl"`
	// Lang is the admin caller's active UI language (pt/en/es). Optional —
	// defaults to "pt" on empty/unrecognized values.
	Lang string `json:"lang"`
}

type ResetPasswordRequest struct {
	Token    string `json:"token"`
	Password string `json:"password"`
}
