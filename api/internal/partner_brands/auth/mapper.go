package partnerauth

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToAuthBrandResponse(b AuthBrandModel) AuthBrandResponse {
	return AuthBrandResponse{
		ID:        b.ID.String(),
		PartnerID: b.PartnerID.String(),
		LogoUrl:   b.LogoUrl,
		Name:      b.Name,
		Code:      b.Code,
		CreatedAt: b.CreatedAt,
	}
}

func FromDBToAuthBrandModel(dbBrand sqlc.PartnerBrand) AuthBrandModel {
	return AuthBrandModel{
		ID:        dbBrand.ID,
		PartnerID: dbBrand.PartnerID,
		LogoUrl:   dbBrand.LogoUrl,
		Name:      dbBrand.Name,
		Code:      dbBrand.Code,
		CreatedAt: dbBrand.CreatedAt,
		UpdatedAt: dbBrand.UpdatedAt,
	}
}
