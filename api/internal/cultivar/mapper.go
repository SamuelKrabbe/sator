package cultivar

import (
	"encoding/json"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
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
	uses := m.Uses
	if uses == nil {
		uses = []string{}
	}
	sources := make([]DetailsSourceResponse, 0, len(m.Sources))
	for _, src := range m.Sources {
		sources = append(sources, DetailsSourceResponse(src))
	}
	return CultivarDetailsResponse{
		ID:                    m.ID.String(),
		CultivarID:            m.CultivarID.String(),
		Uses:                  uses,
		GrowthCycle:           m.GrowthCycle,
		Propagation:           m.Propagation,
		FertilityRequirement:  m.FertilityRequirement,
		DroughtTolerance:      m.DroughtTolerance,
		WaterloggingTolerance: m.WaterloggingTolerance,
		ColdTolerance:         m.ColdTolerance,
		SpittlebugResistance:  m.SpittlebugResistance,
		DmYieldTHaYear:        numRangeToResponse(m.DmYieldTHaYear),
		CrudeProteinPct:       numRangeToResponse(m.CrudeProteinPct),
		StockingRateUaHa:      numRangeToResponse(m.StockingRateUaHa),
		DailyGainG:            numRangeToResponse(m.DailyGainG),
		GroundCoverSpeed:      m.GroundCoverSpeed,
		DesiccationEase:       m.DesiccationEase,
		ShadeTolerance:        m.ShadeTolerance,
		IntercroppingEase:     m.IntercroppingEase,
		SeedingRateKgSpvHa:    numRangeToResponse(m.SeedingRateKgSpvHa),
		TargetPlantsM2:        numRangeToResponse(m.TargetPlantsM2),
		SowingDepthCm:         numRangeToResponse(m.SowingDepthCm),
		Sources:               sources,
		CreatedBy:             m.CreatedBy.String(),
		UpdatedBy:             m.UpdatedBy.String(),
		CreatedAt:             m.CreatedAt.Format(time.RFC3339),
		UpdatedAt:             m.UpdatedAt.Format(time.RFC3339),
	}
}

func FromDetailsDB(d sqlc.CultivarDetail) (CultivarDetailsModel, error) {
	sources, err := sourcesFromDB(d.Sources)
	if err != nil {
		return CultivarDetailsModel{}, err
	}
	return CultivarDetailsModel{
		ID:                    d.ID,
		CultivarID:            d.CultivarID,
		Uses:                  d.Uses,
		GrowthCycle:           ToStringPtr(d.GrowthCycle),
		Propagation:           d.Propagation,
		FertilityRequirement:  d.FertilityRequirement,
		DroughtTolerance:      d.DroughtTolerance,
		WaterloggingTolerance: d.WaterloggingTolerance,
		ColdTolerance:         d.ColdTolerance,
		SpittlebugResistance:  d.SpittlebugResistance,
		DmYieldTHaYear:        numericRangeToModel(d.DmYieldTHaYear),
		CrudeProteinPct:       numericRangeToModel(d.CrudeProteinPct),
		StockingRateUaHa:      numericRangeToModel(d.StockingRateUaHa),
		DailyGainG:            numericRangeToModel(d.DailyGainG),
		GroundCoverSpeed:      d.GroundCoverSpeed,
		DesiccationEase:       d.DesiccationEase,
		ShadeTolerance:        d.ShadeTolerance,
		IntercroppingEase:     d.IntercroppingEase,
		SeedingRateKgSpvHa:    numericRangeToModel(d.SeedingRateKgSpvHa),
		TargetPlantsM2:        numericRangeToModel(d.TargetPlantsM2),
		SowingDepthCm:         numericRangeToModel(d.SowingDepthCm),
		Sources:               sources,
		CreatedBy:             d.CreatedBy,
		UpdatedBy:             d.UpdatedBy,
		CreatedAt:             d.CreatedAt,
		UpdatedAt:             d.UpdatedAt,
	}, nil
}

// uses é NOT NULL, então lista ausente é gravada vazia.
func usesForDB(uses []string) []string {
	if uses == nil {
		return []string{}
	}
	return uses
}

func ToDetailsCreateParams(m CultivarDetailsModel) (sqlc.CreateCultivarDetailsParams, error) {
	sources, err := sourcesForDB(m.Sources)
	if err != nil {
		return sqlc.CreateCultivarDetailsParams{}, err
	}
	return sqlc.CreateCultivarDetailsParams{
		CultivarID:            m.CultivarID,
		Uses:                  usesForDB(m.Uses),
		GrowthCycle:           ToGrowthCycle(m.GrowthCycle),
		Propagation:           m.Propagation,
		FertilityRequirement:  m.FertilityRequirement,
		DroughtTolerance:      m.DroughtTolerance,
		WaterloggingTolerance: m.WaterloggingTolerance,
		ColdTolerance:         m.ColdTolerance,
		SpittlebugResistance:  m.SpittlebugResistance,
		DmYieldTHaYear:        ToPgRange(m.DmYieldTHaYear),
		CrudeProteinPct:       ToPgRange(m.CrudeProteinPct),
		StockingRateUaHa:      ToPgRange(m.StockingRateUaHa),
		DailyGainG:            ToPgRange(m.DailyGainG),
		GroundCoverSpeed:      m.GroundCoverSpeed,
		DesiccationEase:       m.DesiccationEase,
		ShadeTolerance:        m.ShadeTolerance,
		IntercroppingEase:     m.IntercroppingEase,
		SeedingRateKgSpvHa:    ToPgRange(m.SeedingRateKgSpvHa),
		TargetPlantsM2:        ToPgRange(m.TargetPlantsM2),
		SowingDepthCm:         ToPgRange(m.SowingDepthCm),
		Sources:               sources,
		CreatedBy:             m.CreatedBy,
		UpdatedBy:             m.UpdatedBy,
	}, nil
}

func ToDetailsUpdateParams(m CultivarDetailsModel) (sqlc.UpdateCultivarDetailsParams, error) {
	sources, err := sourcesForDB(m.Sources)
	if err != nil {
		return sqlc.UpdateCultivarDetailsParams{}, err
	}
	return sqlc.UpdateCultivarDetailsParams{
		CultivarID:            m.CultivarID,
		Uses:                  usesForDB(m.Uses),
		GrowthCycle:           ToGrowthCycle(m.GrowthCycle),
		Propagation:           m.Propagation,
		FertilityRequirement:  m.FertilityRequirement,
		DroughtTolerance:      m.DroughtTolerance,
		WaterloggingTolerance: m.WaterloggingTolerance,
		ColdTolerance:         m.ColdTolerance,
		SpittlebugResistance:  m.SpittlebugResistance,
		DmYieldTHaYear:        ToPgRange(m.DmYieldTHaYear),
		CrudeProteinPct:       ToPgRange(m.CrudeProteinPct),
		StockingRateUaHa:      ToPgRange(m.StockingRateUaHa),
		DailyGainG:            ToPgRange(m.DailyGainG),
		GroundCoverSpeed:      m.GroundCoverSpeed,
		DesiccationEase:       m.DesiccationEase,
		ShadeTolerance:        m.ShadeTolerance,
		IntercroppingEase:     m.IntercroppingEase,
		SeedingRateKgSpvHa:    ToPgRange(m.SeedingRateKgSpvHa),
		TargetPlantsM2:        ToPgRange(m.TargetPlantsM2),
		SowingDepthCm:         ToPgRange(m.SowingDepthCm),
		Sources:               sources,
		UpdatedBy:             m.UpdatedBy,
	}, nil
}

// FromDetailsRequest analisa e normaliza; opções, sinais e ordem das faixas ficam com validateDetails.
func FromDetailsRequest(req *CultivarDetailsRequest, cultivarID, actorID uuid.UUID) (CultivarDetailsModel, error) {
	ranges := make([]*NumRange, 7)
	for i, f := range []struct {
		val  *NumericRangeRequest
		name string
	}{
		{req.DmYieldTHaYear, "dm_yield_t_ha_year"},
		{req.CrudeProteinPct, "crude_protein_pct"},
		{req.StockingRateUaHa, "stocking_rate_ua_ha"},
		{req.DailyGainG, "daily_gain_g"},
		{req.SeedingRateKgSpvHa, "seeding_rate_kg_spv_ha"},
		{req.TargetPlantsM2, "target_plants_m2"},
		{req.SowingDepthCm, "sowing_depth_cm"},
	} {
		r, err := ToNumericRange(f.val)
		if err != nil {
			return CultivarDetailsModel{}, fmt.Errorf("%s: %w", f.name, err)
		}
		ranges[i] = numericRangeToModel(r)
	}

	scales := make([]*int16, 9)
	for i, f := range []struct {
		val  *float64
		name string
	}{
		{req.FertilityRequirement, "fertility_requirement"},
		{req.DroughtTolerance, "drought_tolerance"},
		{req.WaterloggingTolerance, "waterlogging_tolerance"},
		{req.ColdTolerance, "cold_tolerance"},
		{req.SpittlebugResistance, "spittlebug_resistance"},
		{req.GroundCoverSpeed, "ground_cover_speed"},
		{req.DesiccationEase, "desiccation_ease"},
		{req.ShadeTolerance, "shade_tolerance"},
		{req.IntercroppingEase, "intercropping_ease"},
	} {
		n, err := scaleValue(f.val, f.name)
		if err != nil {
			return CultivarDetailsModel{}, err
		}
		scales[i] = n
	}

	sources, err := sourcesFromRequest(req.Sources)
	if err != nil {
		return CultivarDetailsModel{}, err
	}

	return CultivarDetailsModel{
		CultivarID:            cultivarID,
		Uses:                  normalizeUses(req.Uses),
		GrowthCycle:           blankToNil(req.GrowthCycle),
		Propagation:           blankToNil(req.Propagation),
		FertilityRequirement:  scales[0],
		DroughtTolerance:      scales[1],
		WaterloggingTolerance: scales[2],
		ColdTolerance:         scales[3],
		SpittlebugResistance:  scales[4],
		GroundCoverSpeed:      scales[5],
		DesiccationEase:       scales[6],
		ShadeTolerance:        scales[7],
		IntercroppingEase:     scales[8],
		DmYieldTHaYear:        ranges[0],
		CrudeProteinPct:       ranges[1],
		StockingRateUaHa:      ranges[2],
		DailyGainG:            ranges[3],
		SeedingRateKgSpvHa:    ranges[4],
		TargetPlantsM2:        ranges[5],
		SowingDepthCm:         ranges[6],
		Sources:               sources,
		CreatedBy:             actorID,
		UpdatedBy:             actorID,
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

func FromWithDetailsRow(row sqlc.GetCultivarWithDetailsByIDRow) (CultivarWithDetailsModel, error) {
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
	// LEFT JOIN: sem linha de detalhes, toda coluna d.* vem NULL, inclusive o id.
	if row.DetailsID == nil {
		return model, nil
	}
	sources, err := sourcesFromDB(row.Sources)
	if err != nil {
		return CultivarWithDetailsModel{}, err
	}

	details := CultivarDetailsModel{
		ID:                    *row.DetailsID,
		CultivarID:            row.ID,
		Uses:                  row.Uses,
		GrowthCycle:           ToStringPtr(row.GrowthCycle),
		Propagation:           row.Propagation,
		FertilityRequirement:  row.FertilityRequirement,
		DroughtTolerance:      row.DroughtTolerance,
		WaterloggingTolerance: row.WaterloggingTolerance,
		ColdTolerance:         row.ColdTolerance,
		SpittlebugResistance:  row.SpittlebugResistance,
		DmYieldTHaYear:        numericRangeToModel(row.DmYieldTHaYear),
		CrudeProteinPct:       numericRangeToModel(row.CrudeProteinPct),
		StockingRateUaHa:      numericRangeToModel(row.StockingRateUaHa),
		DailyGainG:            numericRangeToModel(row.DailyGainG),
		GroundCoverSpeed:      row.GroundCoverSpeed,
		DesiccationEase:       row.DesiccationEase,
		ShadeTolerance:        row.ShadeTolerance,
		IntercroppingEase:     row.IntercroppingEase,
		SeedingRateKgSpvHa:    numericRangeToModel(row.SeedingRateKgSpvHa),
		TargetPlantsM2:        numericRangeToModel(row.TargetPlantsM2),
		SowingDepthCm:         numericRangeToModel(row.SowingDepthCm),
		Sources:               sources,
	}
	if row.DetailsCreatedBy != nil {
		details.CreatedBy = *row.DetailsCreatedBy
	}
	if row.DetailsUpdatedBy != nil {
		details.UpdatedBy = *row.DetailsUpdatedBy
	}
	if row.DetailsCreatedAt != nil {
		details.CreatedAt = *row.DetailsCreatedAt
	}
	if row.DetailsUpdatedAt != nil {
		details.UpdatedAt = *row.DetailsUpdatedAt
	}
	model.Details = &details
	return model, nil
}

// FromListWithDetailsRow converte direto: as duas consultas com join selecionam as mesmas colunas.
func FromListWithDetailsRow(row sqlc.ListCultivarsWithDetailsRow) (CultivarWithDetailsModel, error) {
	return FromWithDetailsRow(sqlc.GetCultivarWithDetailsByIDRow(row))
}

func blankToNil(s *string) *string {
	if s == nil {
		return nil
	}
	t := strings.TrimSpace(*s)
	if t == "" {
		return nil
	}
	return &t
}

// Duplicatas se fundem e vazios caem; valores desconhecidos ficam para validateDetails
// recusar, e um erro de digitação vira 400 com código, não perda silenciosa.
func normalizeUses(uses []string) []string {
	out := make([]string, 0, len(uses))
	seen := make(map[string]bool, len(uses))
	for _, u := range uses {
		u = strings.TrimSpace(u)
		if u == "" || seen[u] {
			continue
		}
		seen[u] = true
		out = append(out, u)
	}
	return out
}

func scaleValue(v *float64, field string) (*int16, error) {
	n, err := wholeNumber(v, field)
	if err != nil || n == nil {
		return nil, err
	}
	if *n < ScaleMin || *n > ScaleMax {
		return nil, fmt.Errorf("%s: %w", field, myerrors.ErrScaleOutOfRange)
	}
	s := int16(*n)
	return &s, nil
}

func parseDate(v *string, field string) (*time.Time, error) {
	s := blankToNil(v)
	if s == nil {
		return nil, nil
	}
	t, err := time.Parse(time.DateOnly, *s)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", field, myerrors.ErrInvalidDate)
	}
	return &t, nil
}

// O tipo fica como veio, vazio incluso, para validateDetails recusar com código.
func sourcesFromRequest(req []DetailsSourceRequest) ([]DetailsSource, error) {
	out := make([]DetailsSource, 0, len(req))
	for i, r := range req {
		checkedOn, err := parseDate(r.CheckedOn, fmt.Sprintf("sources[%d].checked_on", i))
		if err != nil {
			return nil, err
		}
		var day *string
		if checkedOn != nil {
			d := checkedOn.Format(time.DateOnly)
			day = &d
		}
		src := DetailsSource{Title: blankToNil(r.Title), URL: blankToNil(r.URL), CheckedOn: day}
		if r.Type != nil {
			src.Type = strings.TrimSpace(*r.Type)
		}
		out = append(out, src)
	}
	return out, nil
}

func sourcesFromDB(raw []byte) ([]DetailsSource, error) {
	var sources []DetailsSource
	if len(raw) == 0 {
		return sources, nil
	}
	if err := json.Unmarshal(raw, &sources); err != nil {
		return nil, fmt.Errorf("decoding stored sources: %w", err)
	}
	return sources, nil
}

// sources é NOT NULL, então lista ausente é gravada vazia.
func sourcesForDB(sources []DetailsSource) (json.RawMessage, error) {
	if sources == nil {
		sources = []DetailsSource{}
	}
	raw, err := json.Marshal(sources)
	if err != nil {
		return nil, fmt.Errorf("encoding sources: %w", err)
	}
	return raw, nil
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
		if err := scanFinite(&result.Lower, *r.Lower); err != nil {
			return result, err
		}
		result.LowerType = pgtype.Inclusive
	} else {
		result.LowerType = pgtype.Unbounded
	}

	if !upperEmpty {
		if err := scanFinite(&result.Upper, *r.Upper); err != nil {
			return result, err
		}
		result.UpperType = pgtype.Inclusive
	} else {
		result.UpperType = pgtype.Unbounded
	}

	return result, nil
}

// pgtype lê "NaN" e "Infinity" como numéricos; NaN passaria por toda checagem de limite.
func scanFinite(n *pgtype.Numeric, raw string) error {
	if err := n.Scan(raw); err != nil {
		return err
	}
	if n.NaN || n.InfinityModifier != pgtype.Finite {
		return fmt.Errorf("%q is not a finite number", raw)
	}
	return nil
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

// O request traz contagens como float64 para um decimal chegar até aqui; decodificar
// direto em *int32 falharia com um 400 cru, sem código.
func wholeNumber(v *float64, field string) (*int32, error) {
	if v == nil {
		return nil, nil
	}
	if *v != math.Trunc(*v) || *v < math.MinInt32 || *v > math.MaxInt32 {
		return nil, fmt.Errorf("%s: %w", field, myerrors.ErrIntegerRequired)
	}
	n := int32(*v)
	return &n, nil
}
