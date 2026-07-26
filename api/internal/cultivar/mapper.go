package cultivar

import (
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

// --- Cultivar Mappers ---

func ToResponse(c CultivarModel) CultivarResponse {
	return CultivarResponse{
		ID:        c.ID.String(),
		Name:      c.Name,
		PmsGolden: c.PmsGolden,
		PmsPodium: c.PmsPodium,
		CreatedBy: c.CreatedBy.String(),
		UpdatedBy: c.UpdatedBy.String(),
		CreatedAt: c.CreatedAt.Format(time.RFC3339),
		UpdatedAt: c.UpdatedAt.Format(time.RFC3339),
		IsBrs:     c.IsBrs,
	}
}

func FromDB(dbCultivar sqlc.Cultivar) CultivarModel {
	return CultivarModel{
		ID:        dbCultivar.ID,
		Name:      dbCultivar.Name,
		PmsGolden: dbCultivar.PmsGolden,
		PmsPodium: dbCultivar.PmsPodium,
		CreatedBy: dbCultivar.CreatedBy,
		UpdatedBy: dbCultivar.UpdatedBy,
		CreatedAt: dbCultivar.CreatedAt,
		UpdatedAt: dbCultivar.UpdatedAt,
		IsBrs:     dbCultivar.IsBrs,
	}
}

// --- Cultivar Details Mappers ---

func ToDetailsResponse(m CultivarDetailsModel) CultivarDetailsResponse {
	return CultivarDetailsResponse{
		ID:                          m.ID.String(),
		CultivarID:                  m.CultivarID.String(),
		GrowthForm:                  m.GrowthForm,
		HeightCm:                    numRangeToResponse(m.HeightCm),
		Usage:                       m.Usage,
		RainfallMinMm:               m.RainfallMinMm,
		DryMatterProteinPercent:     numRangeToResponse(m.DryMatterProteinPercent),
		SowingDepthCm:               numRangeToResponse(m.SowingDepthCm),
		GrowthCycle:                 m.GrowthCycle,
		ForageProductionTonMsHaYear: numRangeToResponse(m.ForageProductionTonMsHaYear),
		IndSoilFertility:            m.IndSoilFertility,
		IndDigestibility:            m.IndDigestibility,
		IndPalatability:             m.IndPalatability,
		IndDroughtTolerance:         m.IndDroughtTolerance,
		IndColdTolerance:            m.IndColdTolerance,
		IndSpittlebugTolerance:      m.IndSpittlebugTolerance,
		CreatedBy:                   m.CreatedBy.String(),
		UpdatedBy:                   m.UpdatedBy.String(),
		CreatedAt:                   m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:                   m.UpdatedAt.Format(time.RFC3339),
	}
}

func FromDetailsDB(d sqlc.CultivarDetail) CultivarDetailsModel {
	return CultivarDetailsModel{
		ID:                          d.ID,
		CultivarID:                  d.CultivarID,
		GrowthForm:                  d.GrowthForm,
		HeightCm:                    numericRangeToModel(d.HeightCm),
		Usage:                       d.Usage,
		RainfallMinMm:               d.RainfallMinMm,
		DryMatterProteinPercent:     numericRangeToModel(d.DryMatterProteinPercent),
		SowingDepthCm:               numericRangeToModel(d.SowingDepthCm),
		GrowthCycle:                 ToStringPtr(d.GrowthCycle),
		ForageProductionTonMsHaYear: numericRangeToModel(d.ForageProductionTonMsHaYear),
		IndSoilFertility:            d.IndSoilFertility,
		IndDigestibility:            d.IndDigestibility,
		IndPalatability:             d.IndPalatability,
		IndDroughtTolerance:         d.IndDroughtTolerance,
		IndColdTolerance:            d.IndColdTolerance,
		IndSpittlebugTolerance:      d.IndSpittlebugTolerance,
		CreatedBy:                   d.CreatedBy,
		UpdatedBy:                   d.UpdatedBy,
		CreatedAt:                   d.CreatedAt,
		UpdatedAt:                   d.UpdatedAt,
	}
}

func ToDetailsCreateParams(m CultivarDetailsModel) sqlc.CreateCultivarDetailsParams {
	return sqlc.CreateCultivarDetailsParams{
		CultivarID:                  m.CultivarID,
		GrowthForm:                  m.GrowthForm,
		HeightCm:                    ToPgRange(m.HeightCm),
		Usage:                       m.Usage,
		RainfallMinMm:               m.RainfallMinMm,
		DryMatterProteinPercent:     ToPgRange(m.DryMatterProteinPercent),
		SowingDepthCm:               ToPgRange(m.SowingDepthCm),
		GrowthCycle:                 ToGrowthCycle(m.GrowthCycle),
		ForageProductionTonMsHaYear: ToPgRange(m.ForageProductionTonMsHaYear),
		IndSoilFertility:            m.IndSoilFertility,
		IndDigestibility:            m.IndDigestibility,
		IndPalatability:             m.IndPalatability,
		IndDroughtTolerance:         m.IndDroughtTolerance,
		IndColdTolerance:            m.IndColdTolerance,
		IndSpittlebugTolerance:      m.IndSpittlebugTolerance,
		CreatedBy:                   m.CreatedBy,
		UpdatedBy:                   m.UpdatedBy,
	}
}

func ToDetailsUpdateParams(m CultivarDetailsModel) sqlc.UpdateCultivarDetailsParams {
	return sqlc.UpdateCultivarDetailsParams{
		CultivarID:                  m.CultivarID,
		GrowthForm:                  m.GrowthForm,
		HeightCm:                    ToPgRange(m.HeightCm),
		Usage:                       m.Usage,
		RainfallMinMm:               m.RainfallMinMm,
		DryMatterProteinPercent:     ToPgRange(m.DryMatterProteinPercent),
		SowingDepthCm:               ToPgRange(m.SowingDepthCm),
		GrowthCycle:                 ToGrowthCycle(m.GrowthCycle),
		ForageProductionTonMsHaYear: ToPgRange(m.ForageProductionTonMsHaYear),
		IndSoilFertility:            m.IndSoilFertility,
		IndDigestibility:            m.IndDigestibility,
		IndPalatability:             m.IndPalatability,
		IndDroughtTolerance:         m.IndDroughtTolerance,
		IndColdTolerance:            m.IndColdTolerance,
		IndSpittlebugTolerance:      m.IndSpittlebugTolerance,
		UpdatedBy:                   m.UpdatedBy,
	}
}

func FromDetailsRequest(req *CultivarDetailsRequest, cultivarID, actorID uuid.UUID) (CultivarDetailsModel, error) {
	heightCm, err := ToNumericRange(req.HeightCm)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("height_cm: %w", err)
	}
	dryMatter, err := ToNumericRange(req.DryMatterProteinPercent)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("dry_matter_protein_percent: %w", err)
	}
	sowingDepth, err := ToNumericRange(req.SowingDepthCm)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("sowing_depth_cm: %w", err)
	}
	forage, err := ToNumericRange(req.ForageProductionTonMsHaYear)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("forage_production_ton_ms_ha_year: %w", err)
	}

	return CultivarDetailsModel{
		CultivarID:                  cultivarID,
		GrowthForm:                  req.GrowthForm,
		HeightCm:                    numericRangeToModel(heightCm),
		Usage:                       req.Usage,
		RainfallMinMm:               req.RainfallMinMm,
		DryMatterProteinPercent:     numericRangeToModel(dryMatter),
		SowingDepthCm:               numericRangeToModel(sowingDepth),
		GrowthCycle:                 req.GrowthCycle,
		ForageProductionTonMsHaYear: numericRangeToModel(forage),
		IndSoilFertility:            req.IndSoilFertility,
		IndDigestibility:            req.IndDigestibility,
		IndPalatability:             req.IndPalatability,
		IndDroughtTolerance:         req.IndDroughtTolerance,
		IndColdTolerance:            req.IndColdTolerance,
		IndSpittlebugTolerance:      req.IndSpittlebugTolerance,
		CreatedBy:                   actorID,
		UpdatedBy:                   actorID,
	}, nil
}

// --- Joined Offline Mappers ---

func ToWithDetailsResponse(c CultivarWithDetailsModel) CultivarWithDetailsResponse {
	resp := CultivarWithDetailsResponse{
		CultivarResponse: ToResponse(c.Cultivar),
	}
	if c.Details != nil {
		detResp := ToDetailsResponse(*c.Details)
		resp.Details = &detResp
	}
	return resp
}

func FromWithDetailsRow(row sqlc.GetCultivarWithDetailsByIDRow) CultivarWithDetailsModel {
	model := CultivarWithDetailsModel{
		Cultivar: CultivarModel{
			ID:        row.ID,
			Name:      row.Name,
			PmsGolden: row.PmsGolden,
			PmsPodium: row.PmsPodium,
			CreatedBy: row.CreatedBy,
			UpdatedBy: row.UpdatedBy,
			CreatedAt: row.CreatedAt,
			UpdatedAt: row.UpdatedAt,
			IsBrs:     row.IsBrs,
		},
	}

	if row.GrowthForm != nil || row.Usage != nil || row.RainfallMinMm != nil {
		var createdByUUID, updatedByUUID uuid.UUID
		if row.DetailsCreatedBy != nil {
			createdByUUID = *row.DetailsCreatedBy
		}
		if row.DetailsUpdatedBy != nil {
			updatedByUUID = *row.DetailsUpdatedBy
		}
		var createdAtTime, updatedAtTime time.Time
		if row.DetailsCreatedAt != nil {
			createdAtTime = *row.DetailsCreatedAt
		}
		if row.DetailsUpdatedAt != nil {
			updatedAtTime = *row.DetailsUpdatedAt
		}

		var detailsID uuid.UUID
		if row.DetailsID != nil {
			detailsID = *row.DetailsID
		}

		model.Details = &CultivarDetailsModel{
			ID:                          detailsID,
			CultivarID:                  row.ID,
			GrowthForm:                  row.GrowthForm,
			HeightCm:                    numericRangeToModel(row.HeightCm),
			Usage:                       row.Usage,
			RainfallMinMm:               row.RainfallMinMm,
			DryMatterProteinPercent:     numericRangeToModel(row.DryMatterProteinPercent),
			SowingDepthCm:               numericRangeToModel(row.SowingDepthCm),
			GrowthCycle:                 ToStringPtr(row.GrowthCycle),
			ForageProductionTonMsHaYear: numericRangeToModel(row.ForageProductionTonMsHaYear),
			IndSoilFertility:            row.IndSoilFertility,
			IndDigestibility:            row.IndDigestibility,
			IndPalatability:             row.IndPalatability,
			IndDroughtTolerance:         row.IndDroughtTolerance,
			IndColdTolerance:            row.IndColdTolerance,
			IndSpittlebugTolerance:      row.IndSpittlebugTolerance,
			CreatedBy:                   createdByUUID,
			UpdatedBy:                   updatedByUUID,
			CreatedAt:                   createdAtTime,
			UpdatedAt:                   updatedAtTime,
		}
	}

	return model
}

func FromListWithDetailsRow(row sqlc.ListCultivarsWithDetailsRow) CultivarWithDetailsModel {
	model := CultivarWithDetailsModel{
		Cultivar: CultivarModel{
			ID:        row.ID,
			Name:      row.Name,
			PmsGolden: row.PmsGolden,
			PmsPodium: row.PmsPodium,
			CreatedBy: row.CreatedBy,
			UpdatedBy: row.UpdatedBy,
			CreatedAt: row.CreatedAt,
			UpdatedAt: row.UpdatedAt,
			IsBrs:     row.IsBrs,
		},
	}

	if row.GrowthForm != nil || row.Usage != nil || row.RainfallMinMm != nil {
		var createdByUUID, updatedByUUID uuid.UUID
		if row.DetailsCreatedBy != nil {
			createdByUUID = *row.DetailsCreatedBy
		}
		if row.DetailsUpdatedBy != nil {
			updatedByUUID = *row.DetailsUpdatedBy
		}
		var createdAtTime, updatedAtTime time.Time
		if row.DetailsCreatedAt != nil {
			createdAtTime = *row.DetailsCreatedAt
		}
		if row.DetailsUpdatedAt != nil {
			updatedAtTime = *row.DetailsUpdatedAt
		}

		var detailsID uuid.UUID
		if row.DetailsID != nil {
			detailsID = *row.DetailsID
		}

		model.Details = &CultivarDetailsModel{
			ID:                          detailsID,
			CultivarID:                  row.ID,
			GrowthForm:                  row.GrowthForm,
			HeightCm:                    numericRangeToModel(row.HeightCm),
			Usage:                       row.Usage,
			RainfallMinMm:               row.RainfallMinMm,
			DryMatterProteinPercent:     numericRangeToModel(row.DryMatterProteinPercent),
			SowingDepthCm:               numericRangeToModel(row.SowingDepthCm),
			GrowthCycle:                 ToStringPtr(row.GrowthCycle),
			ForageProductionTonMsHaYear: numericRangeToModel(row.ForageProductionTonMsHaYear),
			IndSoilFertility:            row.IndSoilFertility,
			IndDigestibility:            row.IndDigestibility,
			IndPalatability:             row.IndPalatability,
			IndDroughtTolerance:         row.IndDroughtTolerance,
			IndColdTolerance:            row.IndColdTolerance,
			IndSpittlebugTolerance:      row.IndSpittlebugTolerance,
			CreatedBy:                   createdByUUID,
			UpdatedBy:                   updatedByUUID,
			CreatedAt:                   createdAtTime,
			UpdatedAt:                   updatedAtTime,
		}
	}

	return model
}

// --- Private Helpers ---

func ToNumericRange(r *NumericRangeRequest) (pgtype.Range[pgtype.Numeric], error) {
	if r == nil {
		return pgtype.Range[pgtype.Numeric]{}, nil
	}

	lowerEmpty := r.Lower == nil || *r.Lower == ""
	upperEmpty := r.Upper == nil || *r.Upper == ""
	if lowerEmpty && upperEmpty {
		return pgtype.Range[pgtype.Numeric]{}, nil
	}

	var result pgtype.Range[pgtype.Numeric]
	result.Valid = true

	if !lowerEmpty {
		if err := result.Lower.Scan(*r.Lower); err != nil {
			return result, err
		}
		result.LowerType = pgtype.Inclusive
	} else {
		result.LowerType = pgtype.Unbounded
	}

	if !upperEmpty {
		if err := result.Upper.Scan(*r.Upper); err != nil {
			return result, err
		}
		result.UpperType = pgtype.Inclusive
	} else {
		result.UpperType = pgtype.Unbounded
	}

	return result, nil
}

func ToPgRange(r *NumRange) pgtype.Range[pgtype.Numeric] {
	if r == nil || (r.Lower == nil && r.Upper == nil) {
		return pgtype.Range[pgtype.Numeric]{}
	}

	var result pgtype.Range[pgtype.Numeric]
	result.Valid = true

	if r.Lower != nil {
		_ = result.Lower.Scan(fmt.Sprintf("%g", *r.Lower))
		result.LowerType = pgtype.Inclusive
	} else {
		result.LowerType = pgtype.Unbounded
	}

	if r.Upper != nil {
		_ = result.Upper.Scan(fmt.Sprintf("%g", *r.Upper))
		result.UpperType = pgtype.Inclusive
	} else {
		result.UpperType = pgtype.Unbounded
	}

	return result
}

func numericRangeToModel(r pgtype.Range[pgtype.Numeric]) *NumRange {
	if !r.Valid {
		return nil
	}
	var lower, upper *float64
	if r.Lower.Valid {
		if f, err := r.Lower.Float64Value(); err == nil && f.Valid {
			lower = &f.Float64
		}
	}
	if r.Upper.Valid {
		if f, err := r.Upper.Float64Value(); err == nil && f.Valid {
			upper = &f.Float64
		}
	}
	return &NumRange{Lower: lower, Upper: upper}
}

func numRangeToResponse(r *NumRange) *NumericRangeResponse {
	if r == nil {
		return nil
	}
	resp := &NumericRangeResponse{}
	if r.Lower != nil {
		resp.Lower = fmt.Sprintf("%g", *r.Lower)
	}
	if r.Upper != nil {
		resp.Upper = fmt.Sprintf("%g", *r.Upper)
	}
	return resp
}

func ToGrowthCycle(s *string) *sqlc.GrowthCycleEnum {
	if s == nil {
		return nil
	}
	switch sqlc.GrowthCycleEnum(*s) {
	case sqlc.GrowthCycleEnumPerene, sqlc.GrowthCycleEnumAnual:
		g := sqlc.GrowthCycleEnum(*s)
		return &g
	default:
		return nil
	}
}

func ToStringPtr(g *sqlc.GrowthCycleEnum) *string {
	if g == nil {
		return nil
	}
	s := string(*g)
	return &s
}
