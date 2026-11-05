package partner

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToImageResponse(m *image.ImageSummaryModel) *image.ImageSummaryResponse {
	if m == nil {
		return nil
	}
	return &image.ImageSummaryResponse{
		StorageKey: m.StorageKey,
		MimeType:   m.MimeType,
		Width:      m.Width,
		Height:     m.Height,
		Hash:       m.Hash,
	}
}

func ToResponse(m PartnerModel) PartnerResponse {
	return PartnerResponse{
		ID:          m.ID,
		Name:        m.Name,
		Slug:        m.Slug,
		LogoImageID: m.LogoImageID,
		LogoImage:   ToImageResponse(m.LogoImage),
		WebsiteURL:  m.WebsiteURL,
		Description: m.Description,
		IsActive:    m.IsActive,
		LogoPlate:   m.LogoPlate,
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

// FromDB trata linhas de CreatePartner/UpdatePartner (sem joins).
func FromDB(row sqlc.Partner) PartnerModel {
	return PartnerModel{
		ID:          row.ID,
		Name:        row.Name,
		Slug:        row.Slug,
		LogoImageID: row.LogoImageID,
		WebsiteURL:  row.WebsiteUrl,
		Description: row.Description,
		IsActive:    row.IsActive,
		LogoPlate:   row.LogoPlate,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
		Metadata:    row.Metadata,
	}
}

// FromListRow trata linhas de ListPartners (inclui joins de imagem).
func FromListRow(row sqlc.ListPartnersRow) PartnerModel {
	model := PartnerModel{
		ID:          row.ID,
		Name:        row.Name,
		Slug:        row.Slug,
		LogoImageID: row.LogoImageID,
		WebsiteURL:  row.WebsiteUrl,
		Description: row.Description,
		IsActive:    row.IsActive,
		LogoPlate:   row.LogoPlate,
		CreatedAt:   row.CreatedAt,
		UpdatedAt:   row.UpdatedAt,
		Metadata:    row.Metadata,
	}

	if row.LogoStorageKey != nil && *row.LogoStorageKey != "" {
		var mime string
		if row.LogoMimeType != nil {
			mime = *row.LogoMimeType
		}
		model.LogoImage = &image.ImageSummaryModel{
			StorageKey: *row.LogoStorageKey,
			MimeType:   mime,
			Width:      row.LogoWidth,
			Height:     row.LogoHeight,
			Hash:       row.LogoHash,
		}
	}

	return model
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
