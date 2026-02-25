package cultivardetails

import (
	"errors"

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

// resolvedCultivarDetails holds the converted pgtype values from CultivarDetailsFields.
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

func resolveFields(f *CultivarDetailsFields) (resolvedCultivarDetails, error) {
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

func (req *CreateCultivarDetailsRequest) ToParams(cultivarID string, userID pgtype.UUID) (sqlc.CreateCultivarDetailsParams, error) {
	var params sqlc.CreateCultivarDetailsParams

	if cultivarID == "" {
		return params, errors.New("cultivar_id is required")
	}
	if err := params.CultivarID.Scan(cultivarID); err != nil {
		return params, err
	}

	r, err := resolveFields(&req.CultivarDetailsFields)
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

func (req *UpdateCultivarDetailsRequest) ToParams(cultivarID string, userID pgtype.UUID) (sqlc.UpdateCultivarDetailsParams, error) {
	var params sqlc.UpdateCultivarDetailsParams

	if cultivarID == "" {
		return params, errors.New("cultivar_id is required")
	}
	if err := params.CultivarID.Scan(cultivarID); err != nil {
		return params, err
	}

	r, err := resolveFields(&req.CultivarDetailsFields)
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
