package partner

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToResponse(m PartnerModel) PartnerResponse {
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

func ToResponses(models []PartnerModel) []PartnerResponse {
	responses := make([]PartnerResponse, len(models))
	for i, m := range models {
		responses[i] = ToResponse(m)
	}
	return responses
}

func FromDB(row sqlc.Partner) PartnerModel {
	return PartnerModel{
		ID:          row.ID,
		Name:        row.Name,
		Slug:        row.Slug,
		LogoURL:     row.LogoUrl,
		WebsiteURL:  row.WebsiteUrl,
		Description: row.Description,
		IsActive:    row.IsActive,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
		Metadata:    row.Metadata,
	}
}

func FromListRow(row sqlc.ListPartnersRow) PartnerModel {
	return PartnerModel{
		ID:          row.ID,
		Name:        row.Name,
		Slug:        row.Slug,
		LogoURL:     row.LogoUrl,
		WebsiteURL:  row.WebsiteUrl,
		Description: row.Description,
		IsActive:    row.IsActive,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
		Metadata:    row.Metadata,
	}
}

func FromListRows(rows []sqlc.ListPartnersRow) []PartnerModel {
	models := make([]PartnerModel, len(rows))
	for i, row := range rows {
		models[i] = FromListRow(row)
	}
	return models
}

func FromIDRow(row sqlc.GetPartnerByIDRow) PartnerModel {
	return FromListRow(sqlc.ListPartnersRow(row))
}

func FromSlugRow(row sqlc.GetPartnerBySlugRow) PartnerModel {
	return FromListRow(sqlc.ListPartnersRow(row))
}
