package partnerauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToAuthBrandResponse(b AuthBrandModel) AuthBrandResponse {
	return AuthBrandResponse{
		ID:          b.ID.String(),
		PartnerID:   b.PartnerID.String(),
		LogoImageID: b.LogoImageID.String(),
		LogoImage:   image.ToSummaryResponse(b.LogoImage),
		LogoPlate:   b.LogoPlate,
		Name:        b.Name,
		Code:        b.Code,
		CanSellBrs:  b.CanSellBrs,
		CreatedAt:   b.CreatedAt,
	}
}

// FromGetPartnerBrandByCodeRowToAuthBrandModel handles GetPartnerBrandByCode's
// joined row (used at login).
func FromGetPartnerBrandByCodeRowToAuthBrandModel(row sqlc.GetPartnerBrandByCodeRow) AuthBrandModel {
	return AuthBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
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

// FromGetPartnerBrandByIDRowToAuthBrandModel handles GetPartnerBrandByID's
// joined row (used by /auth/me).
func FromGetPartnerBrandByIDRowToAuthBrandModel(row sqlc.GetPartnerBrandByIDRow) AuthBrandModel {
	return AuthBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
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
