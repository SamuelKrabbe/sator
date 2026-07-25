package userauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type AuthUserModel struct {
	ID      uuid.UUID
	IsOwner bool
	// OwnershipAckPending is true only for the current owner who hasn't yet
	// seen the "you're now the owner" notice — set by handleSessionMe alone,
	// since that's the one endpoint every session hits on login/reload.
	OwnershipAckPending  bool
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *image.ImageSummaryModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
