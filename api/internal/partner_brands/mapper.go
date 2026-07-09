package partnerbrands

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToResponse(m PartnerBrandModel) PartnerBrandResponse {
	return PartnerBrandResponse{
		ID:        m.ID,
		PartnerID: m.PartnerID,
		Name:      m.Name,
		LogoURL:   m.LogoURL,
		Code:      m.Code,
		CreatedAt: m.CreatedAt.Format(time.RFC3339),
		UpdatedAt: m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []PartnerBrandModel) []PartnerBrandResponse {
	responses := make([]PartnerBrandResponse, len(models))
	for i, m := range models {
		responses[i] = ToResponse(m)
	}
	return responses
}

func FromDB(db sqlc.PartnerBrand) PartnerBrandModel {
	return PartnerBrandModel{
		ID:        db.ID,
		PartnerID: db.PartnerID,
		Name:      db.Name,
		LogoURL:   db.LogoUrl,
		Code:      db.Code,
		CreatedAt: db.CreatedAt,
		UpdatedAt: db.UpdatedAt,
	}
}

func FromDBToList(dbBrands []sqlc.PartnerBrand) []PartnerBrandModel {
	models := make([]PartnerBrandModel, len(dbBrands))
	for i, db := range dbBrands {
		models[i] = FromDB(db)
	}
	return models
}
