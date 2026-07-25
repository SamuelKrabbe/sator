package userauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToAuthUserResponse(u AuthUserModel) AuthUserResponse {
	return AuthUserResponse{
		ID:                  u.ID.String(),
		IsOwner:             u.IsOwner,
		OwnershipAckPending: u.OwnershipAckPending,
		Name:                u.Name,
		Email:               u.Email,
		AvatarImageID:       helpers.UUIDPtrToStringPtr(u.AvatarImageID),
		AvatarImage:         image.ToSummaryResponse(u.AvatarImage),
		CreatedAt:           u.CreatedAt,
	}
}

// FromDBUserToAuthUserModel handles plain sqlc.User rows (CreateUser,
// GetUserByInviteToken) which carry avatar_image_id but no joined image details.
func FromDBUserToAuthUserModel(dbUser sqlc.User, isOwner bool) AuthUserModel {
	return AuthUserModel{
		ID:                   dbUser.ID,
		IsOwner:              isOwner,
		Name:                 dbUser.Name,
		Email:                dbUser.Email,
		AvatarImageID:        dbUser.AvatarImageID,
		CreatedAt:            dbUser.CreatedAt,
		UpdatedAt:            dbUser.UpdatedAt,
		InviteToken:          dbUser.InviteToken,
		InviteTokenExpiresAt: dbUser.InviteTokenExpiresAt,
	}
}

// FromGetUserByEmailRowToAuthUserModel handles GetUserByEmail's joined row
// (includes avatar_storage_key etc. from the images join).
func FromGetUserByEmailRowToAuthUserModel(row sqlc.GetUserByEmailRow, isOwner bool) AuthUserModel {
	return AuthUserModel{
		ID:            row.ID,
		IsOwner:       isOwner,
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

// FromGetUserByIDRowToAuthUserModel handles GetUserByID's joined row (same
// shape as GetUserByEmailRow, just keyed by id instead of email).
func FromGetUserByIDRowToAuthUserModel(row sqlc.GetUserByIDRow, isOwner, ownershipAckPending bool) AuthUserModel {
	return AuthUserModel{
		ID:                  row.ID,
		IsOwner:             isOwner,
		OwnershipAckPending: ownershipAckPending,
		Name:                row.Name,
		Email:               row.Email,
		AvatarImageID:       row.AvatarImageID,
		AvatarImage: image.SummaryFromJoinFields(
			row.AvatarStorageKey, row.AvatarMimeType, row.AvatarWidth, row.AvatarHeight, row.AvatarHash,
		),
		CreatedAt:            row.CreatedAt,
		UpdatedAt:            row.UpdatedAt,
		InviteToken:          row.InviteToken,
		InviteTokenExpiresAt: row.InviteTokenExpiresAt,
	}
}
