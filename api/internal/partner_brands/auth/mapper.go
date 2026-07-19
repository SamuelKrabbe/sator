package partnerauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToAuthBrandResponse(b AuthBrandModel) AuthBrandResponse {
	var logo *BrandLogoImageResponse
	if b.LogoImage != nil {
		logo = &BrandLogoImageResponse{
			StorageKey: b.LogoImage.StorageKey,
			MimeType:   b.LogoImage.MimeType,
			Width:      b.LogoImage.Width,
			Height:     b.LogoImage.Height,
			Hash:       b.LogoImage.Hash,
		}
	}
	return AuthBrandResponse{
		ID:        b.ID.String(),
		PartnerID: b.PartnerID.String(),
		LogoImage: logo,
		Name:      b.Name,
		Code:      b.Code,
		CreatedAt: b.CreatedAt,
	}
}

func fromLogoJoinFields(
	m *AuthBrandModel,
	storageKey, mimeType *string,
	width, height *int32,
	hash *string,
) {
	if storageKey == nil || *storageKey == "" {
		return
	}
	var mime string
	if mimeType != nil {
		mime = *mimeType
	}
	m.LogoImage = &BrandLogoImageModel{
		StorageKey: *storageKey,
		MimeType:   mime,
		Width:      width,
		Height:     height,
		Hash:       hash,
	}
}

// FromGetPartnerBrandByCodeRowToAuthBrandModel handles GetPartnerBrandByCode's
// joined row (used at login).
func FromGetPartnerBrandByCodeRowToAuthBrandModel(row sqlc.GetPartnerBrandByCodeRow) AuthBrandModel {
	m := AuthBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
		LogoImageID: row.LogoImageID,
		Name:        row.Name,
		Code:        row.Code,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
	}
	fromLogoJoinFields(&m, row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash)
	return m
}

// FromGetPartnerBrandByIDRowToAuthBrandModel handles GetPartnerBrandByID's
// joined row (used by /auth/me).
func FromGetPartnerBrandByIDRowToAuthBrandModel(row sqlc.GetPartnerBrandByIDRow) AuthBrandModel {
	m := AuthBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
		LogoImageID: row.LogoImageID,
		Name:        row.Name,
		Code:        row.Code,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
	}
	fromLogoJoinFields(&m, row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash)
	return m
}
