package cultivar

import (
	"fmt"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func ToResponse(c CultivarModel) CultivarResponse {
	resp := CultivarResponse{
		ID:        c.ID.String(),
		Name:      c.Name,
		CreatedBy: c.CreatedBy.String(),
		UpdatedBy: c.UpdatedBy.String(),
		CreatedAt: c.CreatedAt.Format(time.RFC3339),
		UpdatedAt: c.UpdatedAt.Format(time.RFC3339),
		IsBrs:     c.IsBrs,
		Species:   c.Species,
	}
	if c.Species != nil {
		if s, ok := LookupSpecies(*c.Species); ok {
			resp.SpeciesGenus = &s.Genus
			resp.SpeciesLabel = &s.Label
		}
	}
	return resp
}

func FromDB(dbCultivar sqlc.Cultivar) CultivarModel {
	return CultivarModel{
		ID:        dbCultivar.ID,
		Name:      dbCultivar.Name,
		CreatedBy: dbCultivar.CreatedBy,
		UpdatedBy: dbCultivar.UpdatedBy,
		CreatedAt: dbCultivar.CreatedAt,
		UpdatedAt: dbCultivar.UpdatedAt,
		IsBrs:     dbCultivar.IsBrs,
		Species:   dbCultivar.Species,
	}
}

func ToDetailsResponse(m CultivarDetailsModel) CultivarDetailsResponse {
	return CultivarDetailsResponse{
		ID:                          m.ID.String(),
		CultivarID:                  m.CultivarID.String(),
		GrowthForm:                  toLocalizedText(m.GrowthForm),
		HeightCm:                    numRangeToResponse(m.HeightCm),
		Usage:                       toLocalizedText(m.Usage),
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
		GrowthForm:                  localizedFromColumns(d.GrowthFormPt, d.GrowthFormEn, d.GrowthFormEs, &d.GrowthFormSourceLang),
		HeightCm:                    numericRangeToModel(d.HeightCm),
		Usage:                       localizedFromColumns(d.UsagePt, d.UsageEn, d.UsageEs, &d.UsageSourceLang),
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
	growthFormPt, growthFormEn, growthFormEs, growthFormLang := insertLocaleColumns(m.GrowthForm)
	usagePt, usageEn, usageEs, usageLang := insertLocaleColumns(m.Usage)

	return sqlc.CreateCultivarDetailsParams{
		CultivarID:                  m.CultivarID,
		GrowthFormPt:                growthFormPt,
		GrowthFormEn:                growthFormEn,
		GrowthFormEs:                growthFormEs,
		GrowthFormSourceLang:        growthFormLang,
		HeightCm:                    ToPgRange(m.HeightCm),
		UsagePt:                     usagePt,
		UsageEn:                     usageEn,
		UsageEs:                     usageEs,
		UsageSourceLang:             usageLang,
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
	growthFormPt, growthFormEn, growthFormEs, growthFormLang := updateLocaleColumns(m.GrowthForm)
	usagePt, usageEn, usageEs, usageLang := updateLocaleColumns(m.Usage)

	return sqlc.UpdateCultivarDetailsParams{
		CultivarID:                  m.CultivarID,
		GrowthFormPt:                growthFormPt,
		GrowthFormEn:                growthFormEn,
		GrowthFormEs:                growthFormEs,
		GrowthFormSourceLang:        growthFormLang,
		HeightCm:                    ToPgRange(m.HeightCm),
		UsagePt:                     usagePt,
		UsageEn:                     usageEn,
		UsageEs:                     usageEs,
		UsageSourceLang:             usageLang,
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
		UpdatedBy:                   &m.UpdatedBy,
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
		GrowthFormInput:             req.GrowthForm,
		HeightCm:                    numericRangeToModel(heightCm),
		UsageInput:                  req.Usage,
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
			CreatedBy: row.CreatedBy,
			UpdatedBy: row.UpdatedBy,
			CreatedAt: row.CreatedAt,
			UpdatedAt: row.UpdatedAt,
			IsBrs:     row.IsBrs,
			Species:   row.Species,
		},
	}

	if row.GrowthFormPt != nil || row.UsagePt != nil || row.RainfallMinMm != nil {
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
			GrowthForm:                  localizedFromColumns(row.GrowthFormPt, row.GrowthFormEn, row.GrowthFormEs, row.GrowthFormSourceLang),
			HeightCm:                    numericRangeToModel(row.HeightCm),
			Usage:                       localizedFromColumns(row.UsagePt, row.UsageEn, row.UsageEs, row.UsageSourceLang),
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
			CreatedBy: row.CreatedBy,
			UpdatedBy: row.UpdatedBy,
			CreatedAt: row.CreatedAt,
			UpdatedAt: row.UpdatedAt,
			IsBrs:     row.IsBrs,
			Species:   row.Species,
		},
	}

	if row.GrowthFormPt != nil || row.UsagePt != nil || row.RainfallMinMm != nil {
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
			GrowthForm:                  localizedFromColumns(row.GrowthFormPt, row.GrowthFormEn, row.GrowthFormEs, row.GrowthFormSourceLang),
			HeightCm:                    numericRangeToModel(row.HeightCm),
			Usage:                       localizedFromColumns(row.UsagePt, row.UsageEn, row.UsageEs, row.UsageSourceLang),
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

// defaultSourceLang is what the source-lang columns carry when a field has
// never been set: they are NOT NULL with a CHECK IN ('pt', 'en', 'es'), so
// "" is not a legal stand-in for "unknown", and pt is the project's domain
// language and the column default in migration 00021.
const defaultSourceLang = string(translation.LangPT)

// insertLocaleColumns maps one localized field onto the INSERT parameters.
// The insert has no "leave unchanged" case, so an empty locale is simply
// NULL — but the source-lang column is NOT NULL, so it always carries a
// legal locale.
func insertLocaleColumns(l *translation.Localized) (pt, en, es *string, sourceLang string) {
	if l == nil {
		return nil, nil, nil, defaultSourceLang
	}
	return emptyToNil(l.PT), emptyToNil(l.EN), emptyToNil(l.ES), langOrDefault(l.SourceLang)
}

// updateLocaleColumns maps one localized field onto the UPDATE parameters,
// where every column is COALESCE($n, col): nil is SQL NULL and leaves the
// column alone, a non-nil empty string writes ” and clears it. So an absent
// request field (l == nil) must stay nil, and an emptied one (l non-nil, all
// locales empty) must produce non-nil empty strings. Collapsing the two is a
// defect either way — to nil, clearing silently does nothing; to "", any
// partial update wipes the field.
func updateLocaleColumns(l *translation.Localized) (pt, en, es, sourceLang *string) {
	if l == nil {
		return nil, nil, nil, nil
	}
	lang := langOrDefault(l.SourceLang)
	return &l.PT, &l.EN, &l.ES, &lang
}

func emptyToNil(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func langOrDefault(l translation.Lang) string {
	switch l {
	case translation.LangPT, translation.LangEN, translation.LangES:
		return string(l)
	default:
		return defaultSourceLang
	}
}

// localizedFromColumns rebuilds a localized field from its four columns.
// It never returns nil: on the read path there is no "absent" case, and the
// response always carries the object so the frontends can fall back to
// source_lang without a null check.
func localizedFromColumns(pt, en, es, sourceLang *string) *translation.Localized {
	out := &translation.Localized{SourceLang: translation.LangPT}
	if pt != nil {
		out.PT = *pt
	}
	if en != nil {
		out.EN = *en
	}
	if es != nil {
		out.ES = *es
	}
	if sourceLang != nil {
		out.SourceLang = translation.Lang(langOrDefault(translation.Lang(*sourceLang)))
	}
	return out
}

func toLocalizedText(l *translation.Localized) LocalizedText {
	if l == nil {
		return LocalizedText{SourceLang: defaultSourceLang}
	}
	return LocalizedText{
		PT:         l.PT,
		EN:         l.EN,
		ES:         l.ES,
		SourceLang: langOrDefault(l.SourceLang),
	}
}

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
