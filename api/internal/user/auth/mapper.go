package userauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToAuthUserResponse(u AuthUserModel) AuthUserResponse {
	return AuthUserResponse{
		ID:            u.ID.String(),
		IsSuperuser:   u.IsSuperuser,
		Name:          u.Name,
		Email:         u.Email,
		AvatarImageID: helpers.UUIDPtrToStringPtr(u.AvatarImageID),
		AvatarImage:   image.ToSummaryResponse(u.AvatarImage),
		CreatedAt:     u.CreatedAt,
	}
}

// FromDBUserToAuthUserModel trata linhas sqlc.User simples (CreateUser,
// GetUserByInviteToken), que têm avatar_image_id mas não os dados da imagem.
func FromDBUserToAuthUserModel(dbUser sqlc.User) AuthUserModel {
	return AuthUserModel{
		ID:                   dbUser.ID,
		IsSuperuser:          dbUser.IsSuperuser,
		Name:                 dbUser.Name,
		Email:                dbUser.Email,
		AvatarImageID:        dbUser.AvatarImageID,
		CreatedAt:            dbUser.CreatedAt,
		UpdatedAt:            dbUser.UpdatedAt,
		InviteToken:          dbUser.InviteToken,
		InviteTokenExpiresAt: dbUser.InviteTokenExpiresAt,
	}
}

// FromGetUserByEmailRowToAuthUserModel trata a linha com join de GetUserByEmail
// (inclui avatar_storage_key etc. do join com images).
func FromGetUserByEmailRowToAuthUserModel(row sqlc.GetUserByEmailRow) AuthUserModel {
	return AuthUserModel{
		ID:            row.ID,
		IsSuperuser:   row.IsSuperuser,
		Name:          row.Name,
		Email:         row.Email,
		AvatarImageID: row.AvatarImageID,
		AvatarImage: image.SummaryFromJoinFields(
			row.AvatarStorageKey, row.AvatarMimeType, row.AvatarWidth, row.AvatarHeight, row.AvatarHash,
		),
		CreatedAt:            row.CreatedAt,
		UpdatedAt:            row.UpdatedAt,
		InviteToken:          row.InviteToken,
		InviteTokenExpiresAt: row.InviteTokenExpiresAt,
	}
}

// FromGetUserByIDRowToAuthUserModel trata a linha com join de GetUserByID (mesmo
// formato de GetUserByEmailRow, só que por id).
func FromGetUserByIDRowToAuthUserModel(row sqlc.GetUserByIDRow) AuthUserModel {
	return AuthUserModel{
		ID:            row.ID,
		IsSuperuser:   row.IsSuperuser,
		Name:          row.Name,
		Email:         row.Email,
		AvatarImageID: row.AvatarImageID,
		AvatarImage: image.SummaryFromJoinFields(
			row.AvatarStorageKey, row.AvatarMimeType, row.AvatarWidth, row.AvatarHeight, row.AvatarHash,
		),
		CreatedAt:            row.CreatedAt,
		UpdatedAt:            row.UpdatedAt,
		InviteToken:          row.InviteToken,
		InviteTokenExpiresAt: row.InviteTokenExpiresAt,
	}
}
