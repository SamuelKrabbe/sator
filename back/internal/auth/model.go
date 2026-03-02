package auth

import (
	"time"

	"github.com/google/uuid"
)

type AuthUserModel struct {
	ID                   uuid.UUID
	IsOwner              bool
	Name                 *string
	Email                string
	AvatarUrl            *string
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
	DeletedAt            *time.Time
}
