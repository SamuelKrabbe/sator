package partnerbrands

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToResponse(m PartnerBrandModel) PartnerBrandResponse {
	return PartnerBrandResponse{
		ID:             m.ID,
		PartnerID:      m.PartnerID,
		BrandID:        m.BrandID,
		Code:           m.Code,
		IsTest:         m.IsTest,
		ActiveSessions: m.ActiveSessions,
		CreatedAt:      m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:      m.UpdatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []PartnerBrandModel) []PartnerBrandResponse {
	out := make([]PartnerBrandResponse, len(models))
	for i, m := range models {
		out[i] = ToResponse(m)
	}
	return out
}

func FromRow(r sqlc.PartnerBrand) PartnerBrandModel {
	return PartnerBrandModel{
		ID: r.ID, PartnerID: r.PartnerID, BrandID: r.BrandID, Code: r.Code, IsTest: r.IsTest,
		CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
}

func FromGetByIDRow(r sqlc.GetPartnerBrandByIDRow) PartnerBrandModel {
	return PartnerBrandModel{
		ID: r.ID, PartnerID: r.PartnerID, BrandID: r.BrandID, Code: r.Code, IsTest: r.IsTest,
		ActiveSessions: int(r.ActiveSessions), CreatedAt: r.CreatedAt, UpdatedAt: r.UpdatedAt,
	}
}

func FromListRows(rows []sqlc.ListPartnerBrandsRow) []PartnerBrandModel {
	out := make([]PartnerBrandModel, len(rows))
	for i, r := range rows {
		out[i] = FromGetByIDRow(sqlc.GetPartnerBrandByIDRow(r))
	}
	return out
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
