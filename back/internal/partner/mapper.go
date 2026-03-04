package partner

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToPartnerResponse(m PartnerModel) PartnerResponse {
	return PartnerResponse{
		ID:          m.ID,
		Name:        m.Name,
		Slug:        m.Slug,
		LogoURL:     m.LogoURL,
		WebsiteURL:  m.WebsiteURL,
		Description: m.Description,
		IsActive:    m.IsActive,
		CreatedAt:   m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:   m.UpdatedAt.Format(time.RFC3339),
		Metadata:    m.Metadata,
	}
}

func ToPartnerResponseList(models []PartnerModel) []PartnerResponse {
	responses := make([]PartnerResponse, len(models))
	for i, m := range models {
		responses[i] = ToPartnerResponse(m)
	}
	return responses
}

func FromDBToPartnerModel(db sqlc.Partner) PartnerModel {
	return PartnerModel{
		ID:          db.ID,
		Name:        db.Name,
		Slug:        db.Slug,
		LogoURL:     db.LogoURL,
		WebsiteURL:  db.WebsiteURL,
		Description: db.Description,
		IsActive:    db.IsActive,
		CreatedAt:   db.CreatedAt.Time,
		UpdatedAt:   db.UpdatedAt.Time,
		DeletedAt:   &db.DeletedAt.Time,
		Metadata:    db.Metadata,
	}
}

func FromDBToPartnerModelList(dbs []sqlc.Partner) []PartnerModel {
	models := make([]PartnerModel, len(dbs))
	for i, db := range dbs {
		models[i] = FromDBToPartnerModel(db)
	}
	return models
}
