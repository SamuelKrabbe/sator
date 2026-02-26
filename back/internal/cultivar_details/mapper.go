package cultivardetails

import (
	"errors"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/jackc/pgx/v5/pgtype"
)

func textOrNull(s *string) pgtype.Text {
	if s == nil {
		return pgtype.Text{}
	}
	return pgtype.Text{String: *s, Valid: true}
}

func intOrNull(i *int32) pgtype.Int4 {
	if i == nil {
		return pgtype.Int4{}
	}
	return pgtype.Int4{Int32: *i, Valid: true}
}

func convertNumericRange(r *NumericRangeRequest) (pgtype.Range[pgtype.Numeric], error) {
	var result pgtype.Range[pgtype.Numeric]
	if r == nil {
		return result, nil
	}

	if r.Lower != nil {
		var lower pgtype.Numeric
		if err := lower.Scan(*r.Lower); err != nil {
			return result, err
		}
		result.Lower = lower
		result.LowerType = boundType(r.LowerType == "inclusive")
	}

	if r.Upper != nil {
		var upper pgtype.Numeric
		if err := upper.Scan(*r.Upper); err != nil {
			return result, err
		}
		result.Upper = upper
		result.UpperType = boundType(r.UpperType == "inclusive")
	}

	result.Valid = true
	return result, nil
}

func boundType(inclusive bool) pgtype.BoundType {
	if inclusive {
		return pgtype.Inclusive
	}
	return pgtype.Exclusive
}

// resolvedCultivarDetails holds the converted pgtype values from CultivarDetailsRequest
type resolvedCultivarDetails struct {
	GrowthForm                  pgtype.Text
	HeightCm                    pgtype.Range[pgtype.Numeric]
	Usage                       pgtype.Text
	RainfallMinMm               pgtype.Int4
	DryMatterProteinPercent     pgtype.Range[pgtype.Numeric]
	SowingDepthCm               pgtype.Range[pgtype.Numeric]
	GrowthCycle                 sqlc.NullGrowthCycleEnum
	ForageProductionTonMsHaYear pgtype.Range[pgtype.Numeric]
	IndSoilFertility            pgtype.Int4
	IndDigestibility            pgtype.Int4
	IndPalatability             pgtype.Int4
	IndDroughtTolerance         pgtype.Int4
	IndColdTolerance            pgtype.Int4
	IndSpittlebugTolerance      pgtype.Int4
}

func resolveFields(f *CultivarDetailsRequest) (resolvedCultivarDetails, error) {
	var r resolvedCultivarDetails
	var err error

	r.GrowthForm = textOrNull(f.GrowthForm)
	r.Usage = textOrNull(f.Usage)
	r.RainfallMinMm = intOrNull(f.RainfallMinMm)
	r.IndSoilFertility = intOrNull(f.IndSoilFertility)
	r.IndDigestibility = intOrNull(f.IndDigestibility)
	r.IndPalatability = intOrNull(f.IndPalatability)
	r.IndDroughtTolerance = intOrNull(f.IndDroughtTolerance)
	r.IndColdTolerance = intOrNull(f.IndColdTolerance)
	r.IndSpittlebugTolerance = intOrNull(f.IndSpittlebugTolerance)

	if f.GrowthCycle != nil {
		r.GrowthCycle = sqlc.NullGrowthCycleEnum{
			GrowthCycleEnum: sqlc.GrowthCycleEnum(*f.GrowthCycle),
			Valid:           true,
		}
	}

	if r.HeightCm, err = convertNumericRange(f.HeightCm); err != nil {
		return r, err
	}
	if r.DryMatterProteinPercent, err = convertNumericRange(f.DryMatterProteinPercent); err != nil {
		return r, err
	}
	if r.SowingDepthCm, err = convertNumericRange(f.SowingDepthCm); err != nil {
		return r, err
	}
	if r.ForageProductionTonMsHaYear, err = convertNumericRange(f.ForageProductionTonMsHaYear); err != nil {
		return r, err
	}

	return r, nil
}

func (req *CultivarDetailsRequest) ToCreateParams(cultivarID string, userID pgtype.UUID) (sqlc.CreateCultivarDetailsParams, error) {
	var params sqlc.CreateCultivarDetailsParams

	if cultivarID == "" {
		return params, errors.New("cultivar_id is required")
	}

	if err := params.CultivarID.Scan(cultivarID); err != nil {
		return params, err
	}

	r, err := resolveFields(req)
	if err != nil {
		return params, err
	}

	params.GrowthForm = r.GrowthForm
	params.HeightCm = r.HeightCm
	params.Usage = r.Usage
	params.RainfallMinMm = r.RainfallMinMm
	params.DryMatterProteinPercent = r.DryMatterProteinPercent
	params.SowingDepthCm = r.SowingDepthCm
	params.GrowthCycle = r.GrowthCycle
	params.ForageProductionTonMsHaYear = r.ForageProductionTonMsHaYear
	params.IndSoilFertility = r.IndSoilFertility
	params.IndDigestibility = r.IndDigestibility
	params.IndPalatability = r.IndPalatability
	params.IndDroughtTolerance = r.IndDroughtTolerance
	params.IndColdTolerance = r.IndColdTolerance
	params.IndSpittlebugTolerance = r.IndSpittlebugTolerance
	params.CreatedBy = userID
	params.UpdatedBy = userID

	return params, nil
}

func (req *CultivarDetailsRequest) ToUpdateParams(cultivarID string, userID pgtype.UUID) (sqlc.UpdateCultivarDetailsParams, error) {
	var params sqlc.UpdateCultivarDetailsParams

	if cultivarID == "" {
		return params, errors.New("cultivar_id is required")
	}

	if err := params.CultivarID.Scan(cultivarID); err != nil {
		return params, err
	}

	r, err := resolveFields(req)
	if err != nil {
		return params, err
	}

	params.GrowthForm = r.GrowthForm
	params.HeightCm = r.HeightCm
	params.Usage = r.Usage
	params.RainfallMinMm = r.RainfallMinMm
	params.DryMatterProteinPercent = r.DryMatterProteinPercent
	params.SowingDepthCm = r.SowingDepthCm
	params.GrowthCycle = r.GrowthCycle
	params.ForageProductionTonMsHaYear = r.ForageProductionTonMsHaYear
	params.IndSoilFertility = r.IndSoilFertility
	params.IndDigestibility = r.IndDigestibility
	params.IndPalatability = r.IndPalatability
	params.IndDroughtTolerance = r.IndDroughtTolerance
	params.IndColdTolerance = r.IndColdTolerance
	params.IndSpittlebugTolerance = r.IndSpittlebugTolerance
	params.UpdatedBy = userID

	return params, nil
}

func toRangeResponse(r pgtype.Range[pgtype.Numeric]) *NumericRangeResponse {
	if !r.Valid {
		return nil
	}
	lowerType := "inclusive"
	if r.LowerType == pgtype.Exclusive {
		lowerType = "exclusive"
	}
	upperType := "inclusive"
	if r.UpperType == pgtype.Exclusive {
		upperType = "exclusive"
	}
	lower := ""
	if r.Lower.Valid {
		lower = r.Lower.Int.String()
	}
	upper := ""
	if r.Upper.Valid {
		upper = r.Upper.Int.String()
	}
	return &NumericRangeResponse{
		Lower:     lower,
		Upper:     upper,
		LowerType: lowerType,
		UpperType: upperType,
	}
}

func ToCultivarDetailsResponse(d sqlc.CultivarDetail) CultivarDetailsResponse {
	var growthForm *string
	if d.GrowthForm.Valid {
		growthForm = &d.GrowthForm.String
	}
	var usage *string
	if d.Usage.Valid {
		usage = &d.Usage.String
	}
	var growthCycle *string
	if d.GrowthCycle.Valid {
		s := string(d.GrowthCycle.GrowthCycleEnum)
		growthCycle = &s
	}
	var rainfallMinMm *int32
	if d.RainfallMinMm.Valid {
		rainfallMinMm = &d.RainfallMinMm.Int32
	}
	var indSoilFertility *int32
	if d.IndSoilFertility.Valid {
		indSoilFertility = &d.IndSoilFertility.Int32
	}
	var indDigestibility *int32
	if d.IndDigestibility.Valid {
		indDigestibility = &d.IndDigestibility.Int32
	}
	var indPalatability *int32
	if d.IndPalatability.Valid {
		indPalatability = &d.IndPalatability.Int32
	}
	var indDroughtTolerance *int32
	if d.IndDroughtTolerance.Valid {
		indDroughtTolerance = &d.IndDroughtTolerance.Int32
	}
	var indColdTolerance *int32
	if d.IndColdTolerance.Valid {
		indColdTolerance = &d.IndColdTolerance.Int32
	}
	var indSpittlebugTolerance *int32
	if d.IndSpittlebugTolerance.Valid {
		indSpittlebugTolerance = &d.IndSpittlebugTolerance.Int32
	}

	return CultivarDetailsResponse{
		ID:                          d.ID.String(),
		CultivarID:                  d.CultivarID.String(),
		GrowthForm:                  growthForm,
		HeightCm:                    toRangeResponse(d.HeightCm),
		Usage:                       usage,
		RainfallMinMm:               rainfallMinMm,
		DryMatterProteinPercent:     toRangeResponse(d.DryMatterProteinPercent),
		SowingDepthCm:               toRangeResponse(d.SowingDepthCm),
		GrowthCycle:                 growthCycle,
		ForageProductionTonMsHaYear: toRangeResponse(d.ForageProductionTonMsHaYear),
		IndSoilFertility:            indSoilFertility,
		IndDigestibility:            indDigestibility,
		IndPalatability:             indPalatability,
		IndDroughtTolerance:         indDroughtTolerance,
		IndColdTolerance:            indColdTolerance,
		IndSpittlebugTolerance:      indSpittlebugTolerance,
		CreatedAt:                   d.CreatedAt.Time.Format(time.RFC3339),
		UpdatedAt:                   d.UpdatedAt.Time.Format(time.RFC3339),
	}
}
