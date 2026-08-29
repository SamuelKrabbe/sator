package userauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type AuthUserModel struct {
	ID                   uuid.UUID
	IsSuperuser          bool
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *image.ImageSummaryModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
