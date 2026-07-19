package userauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToAuthUserResponse(u AuthUserModel) AuthUserResponse {
	var avatar *AvatarImageResponse
	if u.AvatarImage != nil {
		avatar = &AvatarImageResponse{
			StorageKey: u.AvatarImage.StorageKey,
			MimeType:   u.AvatarImage.MimeType,
			Width:      u.AvatarImage.Width,
			Height:     u.AvatarImage.Height,
			Hash:       u.AvatarImage.Hash,
		}
	}
	return AuthUserResponse{
		ID:          u.ID.String(),
		IsOwner:     u.IsOwner,
		Name:        u.Name,
		Email:       u.Email,
		AvatarImage: avatar,
		CreatedAt:   u.CreatedAt,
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
	m := AuthUserModel{
		ID:                   row.ID,
		IsOwner:              isOwner,
		Name:                 row.Name,
		Email:                row.Email,
		AvatarImageID:        row.AvatarImageID,
		CreatedAt:            row.CreatedAt,
		UpdatedAt:            row.UpdatedAt,
		InviteToken:          row.InviteToken,
		InviteTokenExpiresAt: row.InviteTokenExpiresAt,
	}
	if row.AvatarStorageKey != nil && *row.AvatarStorageKey != "" {
		var mime string
		if row.AvatarMimeType != nil {
			mime = *row.AvatarMimeType
		}
		m.AvatarImage = &AvatarImageModel{
			StorageKey: *row.AvatarStorageKey,
			MimeType:   mime,
			Width:      row.AvatarWidth,
			Height:     row.AvatarHeight,
			Hash:       row.AvatarHash,
		}
	}
	return m
}

// FromGetUserByIDRowToAuthUserModel handles GetUserByID's joined row (same
// shape as GetUserByEmailRow, just keyed by id instead of email).
func FromGetUserByIDRowToAuthUserModel(row sqlc.GetUserByIDRow, isOwner bool) AuthUserModel {
	m := AuthUserModel{
		ID:                   row.ID,
		IsOwner:              isOwner,
		Name:                 row.Name,
		Email:                row.Email,
		AvatarImageID:        row.AvatarImageID,
		CreatedAt:            row.CreatedAt,
		UpdatedAt:            row.UpdatedAt,
		InviteToken:          row.InviteToken,
		InviteTokenExpiresAt: row.InviteTokenExpiresAt,
	}
	if row.AvatarStorageKey != nil && *row.AvatarStorageKey != "" {
		var mime string
		if row.AvatarMimeType != nil {
			mime = *row.AvatarMimeType
		}
		m.AvatarImage = &AvatarImageModel{
			StorageKey: *row.AvatarStorageKey,
			MimeType:   mime,
			Width:      row.AvatarWidth,
			Height:     row.AvatarHeight,
			Hash:       row.AvatarHash,
		}
	}
	return m
}
