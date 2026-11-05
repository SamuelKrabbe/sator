package user

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToResponse(u UserModel) UserResponse {
	return UserResponse{
		ID:            u.ID.String(),
		IsSuperuser:   u.IsSuperuser,
		Name:          u.Name,
		Email:         u.Email,
		AvatarImageID: helpers.UUIDPtrToStringPtr(u.AvatarImageID),
		AvatarImage:   image.ToSummaryResponse(u.AvatarImage),
		CreatedAt:     u.CreatedAt.Format(time.RFC3339),
		Pending:       u.InviteToken != nil,
	}
}

func ToInviteResponse(u UserModel, emailSent bool) UserInviteResponse {
	return UserInviteResponse{
		UserResponse: ToResponse(u),
		EmailSent:    emailSent,
	}
}

// FromCreateOrUpdateRow trata linhas de CreateUser/UpdateUser (RETURNING *, sem join de
// imagem).
func FromCreateOrUpdateRow(dbUser sqlc.User) UserModel {
	return UserModel{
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

// FromGetByIDRow trata a linha com join de GetUserByID.
func FromGetByIDRow(row sqlc.GetUserByIDRow) UserModel {
	return UserModel{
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

// FromGetByEmailRow trata a linha com join de GetUserByEmail.
func FromGetByEmailRow(row sqlc.GetUserByEmailRow) UserModel {
	return UserModel{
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

// FromListRows trata as linhas com join de ListUsers.
func FromListRows(rows []sqlc.ListUsersRow) []UserModel {
	models := make([]UserModel, len(rows))
	for i, row := range rows {
		models[i] = UserModel{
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
	return models
}
