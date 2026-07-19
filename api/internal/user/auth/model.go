package userauth

import (
	"time"

	"github.com/google/uuid"
)

type AvatarImageModel struct {
	StorageKey string
	MimeType   string
	Width      *int32
	Height     *int32
	Hash       *string
}

type AuthUserModel struct {
	ID                   uuid.UUID
	IsOwner              bool
	Name                 *string
	Email                string
	AvatarImageID        *uuid.UUID
	AvatarImage          *AvatarImageModel
	CreatedAt            time.Time
	UpdatedAt            time.Time
	InviteToken          *uuid.UUID
	InviteTokenExpiresAt *time.Time
}
