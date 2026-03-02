package user

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToUserResponse(u UserModel) UserResponse {
	return UserResponse{
		ID:        u.ID.String(),
		Name:      u.Name,
		Email:     u.Email,
		AvatarUrl: u.AvatarUrl,
		CreatedAt: u.CreatedAt.Format(time.RFC3339),
		Pending:   u.InviteToken != nil && u.DeletedAt == nil,
	}
}

func FromDBToUserModel(dbUser sqlc.User) UserModel {
	return UserModel{
		ID:                   dbUser.ID,
		Name:                 dbUser.Name,
		Email:                dbUser.Email,
		AvatarUrl:            dbUser.AvatarUrl,
		CreatedAt:            dbUser.CreatedAt,
		UpdatedAt:            dbUser.UpdatedAt,
		InviteToken:          dbUser.InviteToken,
		InviteTokenExpiresAt: dbUser.InviteTokenExpiresAt,
		DeletedAt:            dbUser.DeletedAt,
	}
}
