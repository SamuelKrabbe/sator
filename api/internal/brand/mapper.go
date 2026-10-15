package brand

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToResponse(m BrandModel) BrandResponse {
	return BrandResponse{
		ID:                m.ID,
		PartnerID:         m.PartnerID,
		Name:              m.Name,
		LogoImageID:       m.LogoImageID,
		LogoImage:         image.ToSummaryResponse(m.LogoImage),
		LogoPlate:         m.LogoPlate,
		CanSellBrs:        m.CanSellBrs,
		IsDefaultBrsBrand: m.IsDefaultBrsBrand,
		CodesCount:        m.CodesCount,
		CreatedAt:         m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:         m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []BrandModel) []BrandResponse {
	out := make([]BrandResponse, len(models))
	for i, m := range models {
		out[i] = ToResponse(m)
	}
	return out
}

// CreateBrand/UpdateBrand rows: RETURNING *, no image join, no count.
func FromRow(b sqlc.Brand) BrandModel {
	return BrandModel{
		ID:                b.ID,
		PartnerID:         b.PartnerID,
		Name:              b.Name,
		LogoImageID:       b.LogoImageID,
		LogoPlate:         b.LogoPlate,
		CanSellBrs:        b.CanSellBrs,
		IsDefaultBrsBrand: b.IsDefaultBrsBrand,
		CreatedAt:         b.CreatedAt,
		UpdatedAt:         b.UpdatedAt,
	}
}

func FromGetByIDRow(r sqlc.GetBrandByIDRow) BrandModel {
	m := FromRow(sqlc.Brand{
		ID: r.ID, PartnerID: r.PartnerID, Name: r.Name, LogoImageID: r.LogoImageID, LogoPlate: r.LogoPlate,
		CanSellBrs: r.CanSellBrs, IsDefaultBrsBrand: r.IsDefaultBrsBrand, CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	})
	m.LogoImage = image.SummaryFromJoinFields(r.LogoStorageKey, r.LogoMimeType, r.LogoWidth, r.LogoHeight, r.LogoHash)
	m.CodesCount = int(r.CodesCount)
	return m
}

func FromListRows(rows []sqlc.ListBrandsRow) []BrandModel {
	out := make([]BrandModel, len(rows))
	for i, r := range rows {
		out[i] = FromGetByIDRow(sqlc.GetBrandByIDRow(r))
	}
	return out
}

func FromListByPartnerRows(rows []sqlc.ListBrandsByPartnerIDRow) []BrandModel {
	out := make([]BrandModel, len(rows))
	for i, r := range rows {
		out[i] = FromGetByIDRow(sqlc.GetBrandByIDRow(r))
	}
	return out
}

func ToBrsBrandResponse(m BrsBrandModel) BrsBrandResponse {
	return BrsBrandResponse{
		ID:                 m.ID,
		Name:               m.Name,
		PartnerLogoImageID: m.PartnerLogoImageID,
		BrandLogoImageID:   m.BrandLogoImageID,
		BrandLogoPlate:     m.BrandLogoPlate,
	}
}

func ToDefaultBrsBrandInfoResponse(m DefaultBrsBrandInfoModel) DefaultBrsBrandInfoResponse {
	return DefaultBrsBrandInfoResponse{ID: m.ID, Name: m.Name}
}
