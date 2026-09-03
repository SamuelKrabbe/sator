package partner

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	partnerbrands "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands"
	"github.com/google/uuid"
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

func ToBrandSummaryResponse(m PartnerBrandSummaryModel) partnerbrands.PartnerBrandSummaryResponse {
	return partnerbrands.PartnerBrandSummaryResponse{
		ID:          m.ID.String(),
		PartnerID:   m.PartnerID.String(),
		Name:        m.Name,
		Code:        m.Code,
		LogoImageID: m.LogoImageID.String(),
		CreatedAt:   m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:   m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToWithBrandsResponse(m PartnerWithBrandsModel) PartnerWithBrandsResponse {
	resp := PartnerWithBrandsResponse{
		PartnerResponse: ToResponse(m.Partner),
		Brands:          make([]partnerbrands.PartnerBrandSummaryResponse, len(m.Brands)),
	}
	for i, b := range m.Brands {
		resp.Brands[i] = ToBrandSummaryResponse(b)
	}
	return resp
}

func ToWithBrandsResponses(models []PartnerWithBrandsModel) []PartnerWithBrandsResponse {
	responses := make([]PartnerWithBrandsResponse, len(models))
	for i, m := range models {
		responses[i] = ToWithBrandsResponse(m)
	}
	return responses
}

// FromDB handles rows from CreatePartner/UpdatePartner (no joins)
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

// FromListRow handles rows from ListPartners (includes image joins)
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

// FromListWithBrandsRows aggregates flat 1:N SQL left-joined rows into hierarchical Go structs
func FromListWithBrandsRows(rows []sqlc.ListPartnersWithBrandsRow) []PartnerWithBrandsModel {
	partnerMap := make(map[uuid.UUID]*PartnerWithBrandsModel)
	var order []uuid.UUID

	for _, r := range rows {
		if _, exists := partnerMap[r.ID]; !exists {
			var img *image.ImageSummaryModel
			if r.LogoStorageKey != nil && *r.LogoStorageKey != "" {
				var mime string
				if r.LogoMimeType != nil {
					mime = *r.LogoMimeType
				}
				img = &image.ImageSummaryModel{
					StorageKey: *r.LogoStorageKey,
					MimeType:   mime,
					Width:      r.LogoWidth,
					Height:     r.LogoHeight,
					Hash:       r.LogoHash,
				}
			}

			partnerMap[r.ID] = &PartnerWithBrandsModel{
				Partner: PartnerModel{
					ID:          r.ID,
					Name:        r.Name,
					Slug:        r.Slug,
					LogoImageID: r.LogoImageID,
					LogoImage:   img,
					WebsiteURL:  r.WebsiteUrl,
					Description: r.Description,
					IsActive:    r.IsActive,
					LogoPlate:   r.LogoPlate,
					CreatedAt:   r.CreatedAt,
					UpdatedAt:   r.UpdatedAt,
					Metadata:    r.Metadata,
				},
				Brands: []PartnerBrandSummaryModel{},
			}
			order = append(order, r.ID)
		}

		if r.BrandID != nil {
			var brandLogo uuid.UUID
			if r.BrandLogoImageID != nil {
				brandLogo = *r.BrandLogoImageID
			}

			var brandCreated, brandUpdated time.Time
			if r.BrandCreatedAt != nil {
				brandCreated = *r.BrandCreatedAt
			}
			if r.BrandUpdatedAt != nil {
				brandUpdated = *r.BrandUpdatedAt
			}

			partnerMap[r.ID].Brands = append(partnerMap[r.ID].Brands, PartnerBrandSummaryModel{
				ID:          *r.BrandID,
				PartnerID:   r.ID,
				Name:        *r.BrandName,
				Code:        *r.BrandCode,
				LogoImageID: brandLogo,
				CreatedAt:   brandCreated,
				UpdatedAt:   brandUpdated,
			})
		}
	}

	result := make([]PartnerWithBrandsModel, 0, len(order))
	for _, id := range order {
		result = append(result, *partnerMap[id])
	}
	return result
}
