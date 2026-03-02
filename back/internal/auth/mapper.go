package auth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToAuthUserResponse(u AuthUserModel) AuthUserResponse {
	return AuthUserResponse{
		ID:        u.ID.String(),
		IsOwner:   u.IsOwner,
		Name:      u.Name,
		Email:     u.Email,
		AvatarUrl: u.AvatarUrl,
		CreatedAt: u.CreatedAt,
	}
}

func FromDBToAuthUserModel(dbUser sqlc.User, isOwner bool) AuthUserModel {
	return AuthUserModel{
		ID:                   dbUser.ID,
		IsOwner:              isOwner,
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
