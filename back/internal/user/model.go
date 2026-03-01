package user

import (
	"time"

	"github.com/google/uuid"
)

type UserModel struct {
	ID                   uuid.UUID
	Name                 *string
	Email                string
	AvatarUrl            *string
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
	DeletedAt            *time.Time
}
