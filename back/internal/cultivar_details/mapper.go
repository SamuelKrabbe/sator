package cultivardetails

import (
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func FromDBToCultivarDetailsModel(d sqlc.CultivarDetail) CultivarDetailsModel {
	return CultivarDetailsModel{
		ID:                          d.ID,
		CultivarID:                  d.CultivarID,
		GrowthForm:                  d.GrowthForm,
		HeightCm:                    numericRangeToModel(d.HeightCm),
		Usage:                       d.Usage,
		RainfallMinMm:               d.RainfallMinMm,
		DryMatterProteinPercent:     numericRangeToModel(d.DryMatterProteinPercent),
		SowingDepthCm:               numericRangeToModel(d.SowingDepthCm),
		GrowthCycle:                 growthCyclePtrToStringPtr(d.GrowthCycle),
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

func ToCultivarDetailsResponse(m CultivarDetailsModel) CultivarDetailsResponse {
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

func ToCreateParams(m CultivarDetailsModel) sqlc.CreateCultivarDetailsParams {
	return sqlc.CreateCultivarDetailsParams{
		CultivarID:                  m.CultivarID,
		GrowthForm:                  m.GrowthForm,
		HeightCm:                    numRangeToPgRange(m.HeightCm),
		Usage:                       m.Usage,
		RainfallMinMm:               m.RainfallMinMm,
		DryMatterProteinPercent:     numRangeToPgRange(m.DryMatterProteinPercent),
		SowingDepthCm:               numRangeToPgRange(m.SowingDepthCm),
		GrowthCycle:                 stringPtrToGrowthCycle(m.GrowthCycle),
		ForageProductionTonMsHaYear: numRangeToPgRange(m.ForageProductionTonMsHaYear),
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

func ToUpdateParams(m CultivarDetailsModel) sqlc.UpdateCultivarDetailsParams {
	return sqlc.UpdateCultivarDetailsParams{
		CultivarID:                  m.CultivarID,
		GrowthForm:                  m.GrowthForm,
		HeightCm:                    numRangeToPgRange(m.HeightCm),
		Usage:                       m.Usage,
		RainfallMinMm:               m.RainfallMinMm,
		DryMatterProteinPercent:     numRangeToPgRange(m.DryMatterProteinPercent),
		SowingDepthCm:               numRangeToPgRange(m.SowingDepthCm),
		GrowthCycle:                 stringPtrToGrowthCycle(m.GrowthCycle),
		ForageProductionTonMsHaYear: numRangeToPgRange(m.ForageProductionTonMsHaYear),
		IndSoilFertility:            m.IndSoilFertility,
		IndDigestibility:            m.IndDigestibility,
		IndPalatability:             m.IndPalatability,
		IndDroughtTolerance:         m.IndDroughtTolerance,
		IndColdTolerance:            m.IndColdTolerance,
		IndSpittlebugTolerance:      m.IndSpittlebugTolerance,
		UpdatedBy:                   m.UpdatedBy,
	}
}

func (req *CultivarDetailsRequest) FromRequestToCultivarDetailsModel(cultivarID uuid.UUID, actorID uuid.UUID) (CultivarDetailsModel, error) {
	heightCm, err := requestToNumericRange(req.HeightCm)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("height_cm: %w", err)
	}
	dryMatter, err := requestToNumericRange(req.DryMatterProteinPercent)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("dry_matter_protein_percent: %w", err)
	}
	sowingDepth, err := requestToNumericRange(req.SowingDepthCm)
	if err != nil {
		return CultivarDetailsModel{}, fmt.Errorf("sowing_depth_cm: %w", err)
	}
	forage, err := requestToNumericRange(req.ForageProductionTonMsHaYear)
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

// --- private helpers ---

func requestToNumericRange(r *NumericRangeRequest) (pgtype.Range[pgtype.Numeric], error) {
	if r == nil {
		return pgtype.Range[pgtype.Numeric]{}, nil
	}
	var result pgtype.Range[pgtype.Numeric]
	if r.Lower != nil {
		if err := result.Lower.Scan(*r.Lower); err != nil {
			return result, err
		}
		result.LowerType = pgtype.Inclusive
	}
	if r.Upper != nil {
		if err := result.Upper.Scan(*r.Upper); err != nil {
			return result, err
		}
		result.UpperType = pgtype.Inclusive
	}
	result.Valid = true
	return result, nil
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

func numRangeToPgRange(r *NumRange) pgtype.Range[pgtype.Numeric] {
	if r == nil {
		return pgtype.Range[pgtype.Numeric]{}
	}
	var result pgtype.Range[pgtype.Numeric]
	result.Valid = true
	if r.Lower != nil {
		_ = result.Lower.Scan(fmt.Sprintf("%g", *r.Lower))
		result.LowerType = pgtype.Inclusive
	}
	if r.Upper != nil {
		_ = result.Upper.Scan(fmt.Sprintf("%g", *r.Upper))
		result.UpperType = pgtype.Inclusive
	}
	return result
}

// func int32PtrToPgInt4(v *int32) pgtype.Int4 {
// 	if v == nil {
// 		return pgtype.Int4{}
// 	}
// 	return pgtype.Int4{Int32: *v, Valid: true}
// }

func stringPtrToGrowthCycle(s *string) *sqlc.GrowthCycleEnum {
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

func growthCyclePtrToStringPtr(g *sqlc.GrowthCycleEnum) *string {
	if g == nil {
		return nil
	}
	s := string(*g)
	return &s
}
