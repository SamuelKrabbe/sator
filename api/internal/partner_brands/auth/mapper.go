package partnerauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToAuthBrandResponse(b AuthBrandModel) AuthBrandResponse {
	return AuthBrandResponse{
		ID:          b.ID.String(),
		PartnerID:   b.PartnerID.String(),
		BrandID:     b.BrandID.String(),
		LogoImageID: b.LogoImageID.String(),
		LogoImage:   image.ToSummaryResponse(b.LogoImage),
		LogoPlate:   b.LogoPlate,
		Name:        b.Name,
		Code:        b.Code,
		CanSellBrs:  b.CanSellBrs,
		CreatedAt:   b.CreatedAt,
	}
}

// FromBrandSessionByCodeRow trata a linha com joins de GetBrandSessionByCode (usada no login).
func FromBrandSessionByCodeRow(row sqlc.GetBrandSessionByCodeRow) AuthBrandModel {
	return AuthBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
		BrandID:     row.BrandID,
		LogoImageID: row.LogoImageID,
		LogoImage: image.SummaryFromJoinFields(
			row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
		),
		LogoPlate:  row.LogoPlate,
		Name:       row.Name,
		Code:       row.Code,
		CanSellBrs: row.CanSellBrs,
		CreatedAt:  row.CreatedAt,
		UpdatedAt:  row.UpdatedAt,
	}
}

// FromBrandSessionByIDRow trata a linha com joins de GetBrandSessionByID (usada por /auth/me).
func FromBrandSessionByIDRow(row sqlc.GetBrandSessionByIDRow) AuthBrandModel {
	return AuthBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
		BrandID:     row.BrandID,
		LogoImageID: row.LogoImageID,
		LogoImage: image.SummaryFromJoinFields(
			row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
		),
		LogoPlate:  row.LogoPlate,
		Name:       row.Name,
		Code:       row.Code,
		CanSellBrs: row.CanSellBrs,
		CreatedAt:  row.CreatedAt,
		UpdatedAt:  row.UpdatedAt,
	}
}
