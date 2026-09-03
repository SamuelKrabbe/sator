package partnerbrands

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

func ToResponse(m PartnerBrandModel) PartnerBrandResponse {
	return PartnerBrandResponse{
		ID:                m.ID,
		PartnerID:         m.PartnerID,
		Name:              m.Name,
		LogoImageID:       m.LogoImageID,
		LogoImage:         image.ToSummaryResponse(m.LogoImage),
		LogoPlate:         m.LogoPlate,
		Code:              m.Code,
		CanSellBrs:        m.CanSellBrs,
		IsDefaultBrsBrand: m.IsDefaultBrsBrand,
		ActiveSessions:    m.ActiveSessions,
		CreatedAt:         m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:         m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []PartnerBrandModel) []PartnerBrandResponse {
	responses := make([]PartnerBrandResponse, len(models))
	for i, m := range models {
		responses[i] = ToResponse(m)
	}
	return responses
}

// FromCreateOrUpdateRow handles CreatePartnerBrand/UpdatePartnerBrand rows
// (RETURNING *, no image join).
func FromCreateOrUpdateRow(db sqlc.PartnerBrand) PartnerBrandModel {
	return PartnerBrandModel{
		ID:                db.ID,
		PartnerID:         db.PartnerID,
		Name:              db.Name,
		LogoImageID:       db.LogoImageID,
		LogoPlate:         db.LogoPlate,
		Code:              db.Code,
		CanSellBrs:        db.CanSellBrs,
		IsDefaultBrsBrand: db.IsDefaultBrsBrand,
		CreatedAt:         db.CreatedAt,
		UpdatedAt:         db.UpdatedAt,
	}
}

// FromGetByIDRow handles GetPartnerBrandByID's joined row.
func FromGetByIDRow(row sqlc.GetPartnerBrandByIDRow) PartnerBrandModel {
	return PartnerBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
		Name:        row.Name,
		LogoImageID: row.LogoImageID,
		LogoImage: image.SummaryFromJoinFields(
			row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
		),
		LogoPlate:         row.LogoPlate,
		Code:              row.Code,
		CanSellBrs:        row.CanSellBrs,
		IsDefaultBrsBrand: row.IsDefaultBrsBrand,
		CreatedAt:         row.CreatedAt,
		UpdatedAt:         row.UpdatedAt,
	}
}

// FromGetByCodeRow handles GetPartnerBrandByCode's joined row.
func FromGetByCodeRow(row sqlc.GetPartnerBrandByCodeRow) PartnerBrandModel {
	return PartnerBrandModel{
		ID:          row.ID,
		PartnerID:   row.PartnerID,
		Name:        row.Name,
		LogoImageID: row.LogoImageID,
		LogoImage: image.SummaryFromJoinFields(
			row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
		),
		LogoPlate:         row.LogoPlate,
		Code:              row.Code,
		CanSellBrs:        row.CanSellBrs,
		IsDefaultBrsBrand: row.IsDefaultBrsBrand,
		CreatedAt:         row.CreatedAt,
		UpdatedAt:         row.UpdatedAt,
	}
}

// ToBrsBrandResponse maps the resolved BRS watermark brand to its wire form.
func ToBrsBrandResponse(m BrsBrandModel) BrsBrandResponse {
	return BrsBrandResponse{
		ID:                 m.ID,
		Name:               m.Name,
		PartnerLogoImageID: m.PartnerLogoImageID,
		BrandLogoImageID:   m.BrandLogoImageID,
	}
}

// ToDefaultBrsBrandInfoResponse maps the current default BRS brand holder's
// identity to its wire form.
func ToDefaultBrsBrandInfoResponse(m DefaultBrsBrandInfoModel) DefaultBrsBrandInfoResponse {
	return DefaultBrsBrandInfoResponse{
		ID:   m.ID,
		Name: m.Name,
	}
}

// FromListRows handles ListPartnerBrandsByPartnerID's joined rows.
func FromListRows(rows []sqlc.ListPartnerBrandsByPartnerIDRow) []PartnerBrandModel {
	models := make([]PartnerBrandModel, len(rows))
	for i, row := range rows {
		models[i] = PartnerBrandModel{
			ID:          row.ID,
			PartnerID:   row.PartnerID,
			Name:        row.Name,
			LogoImageID: row.LogoImageID,
			LogoImage: image.SummaryFromJoinFields(
				row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
			),
			LogoPlate:         row.LogoPlate,
			Code:              row.Code,
			CanSellBrs:        row.CanSellBrs,
			IsDefaultBrsBrand: row.IsDefaultBrsBrand,
			ActiveSessions:    int(row.ActiveSessions),
			CreatedAt:         row.CreatedAt,
			UpdatedAt:         row.UpdatedAt,
		}
	}
	return models
}

// The cross-partner list: same fields as FromListRows, different generated row type.
func FromListAllRows(rows []sqlc.ListPartnerBrandsRow) []PartnerBrandModel {
	models := make([]PartnerBrandModel, len(rows))
	for i, row := range rows {
		models[i] = PartnerBrandModel{
			ID:          row.ID,
			PartnerID:   row.PartnerID,
			Name:        row.Name,
			LogoImageID: row.LogoImageID,
			LogoImage: image.SummaryFromJoinFields(
				row.LogoStorageKey, row.LogoMimeType, row.LogoWidth, row.LogoHeight, row.LogoHash,
			),
			LogoPlate:         row.LogoPlate,
			Code:              row.Code,
			CanSellBrs:        row.CanSellBrs,
			IsDefaultBrsBrand: row.IsDefaultBrsBrand,
			ActiveSessions:    int(row.ActiveSessions),
			CreatedAt:         row.CreatedAt,
			UpdatedAt:         row.UpdatedAt,
		}
	}
	return models
}

// fromText flattens a nullable joined column to a plain string; a NULL geo
// or user-agent column just means that login had nothing to record.
func fromText(t *string) string {
	if t == nil {
		return ""
	}
	return *t
}

func FromLoginAnalyticsBreakdownRows(rows []sqlc.GetLoginAnalyticsBreakdownRow) []LoginAnalyticsBreakdownModel {
	models := make([]LoginAnalyticsBreakdownModel, len(rows))
	for i, row := range rows {
		models[i] = LoginAnalyticsBreakdownModel{
			Browser:    fromText(row.Browser),
			Os:         fromText(row.Os),
			DeviceType: fromText(row.DeviceType),
			GeoCountry: fromText(row.GeoCountry),
			GeoState:   fromText(row.GeoState),
			GeoCity:    fromText(row.GeoCity),
			EventCount: int(row.EventCount),
		}
	}
	return models
}

func ToLoginAnalyticsBreakdownResponses(models []LoginAnalyticsBreakdownModel) []LoginAnalyticsBreakdownResponse {
	responses := make([]LoginAnalyticsBreakdownResponse, len(models))
	for i, m := range models {
		responses[i] = LoginAnalyticsBreakdownResponse{
			Browser:    m.Browser,
			Os:         m.Os,
			DeviceType: m.DeviceType,
			GeoCountry: m.GeoCountry,
			GeoState:   m.GeoState,
			GeoCity:    m.GeoCity,
			EventCount: m.EventCount,
		}
	}
	return responses
}
