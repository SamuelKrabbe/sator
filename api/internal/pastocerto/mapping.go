package pastocerto

import (
	"fmt"
	"strings"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

// Pair is one variable as the page shows it.
type Pair struct {
	Tab   string `json:"tab"`
	Label string `json:"label"`
	Value string `json:"value"`
}

// Labels exactly as Pasto Certo shows them on 2026-10-20, whitespace collapsed.
const (
	labelCommonName    = "Nome comum"
	labelCultivar      = "Cultivar"
	labelPropagation   = "Propagação"
	labelFertility     = "Nível de exigência em fertilidade"
	labelDrought       = "Tolerância a seca"
	labelWaterlogging  = "Tolerância ao Encharcamento / solos com mal drenagem"
	labelCold          = "Tolerância ao Frio"
	labelSpittlebug    = "Resistência às Cigarrinhas típicas das pastagens"
	labelDmYield       = "Produtividade de matéria seca - MS (ton MS/ha/ano)"
	labelProteinWet    = "Proteína bruta (%MS): estação chuvosa"
	labelProteinDry    = "Proteína bruta (%MS): estação seca"
	labelProteinYear   = "PB (%MS)"
	labelStockingWet   = "Taxa de lotação (UA/ha) - águas"
	labelStockingDry   = "Taxa de lotação (UA/ha) - seca"
	labelGainWet       = "Ganho de peso (g/animal/dia) - águas"
	labelGainDry       = "Ganho de peso (g/animal/dia) - seca"
	labelGroundCover   = "Facilidade/rapidez de cobertura do solo"
	labelDesiccation   = "Facilidade de dessecação"
	labelShade         = "Tolerância ao Sombreamento"
	labelIntercropping = "Facilidade de consorciamento com gramíneas anuais"
	labelSeedingRate   = "Semeadura (Quilograma de Sementes Puras Viáveis por hectare - Kg SPV/ha)"
	labelTargetPlants  = "Nº de plantas desejáveis por metro quadrado - 40 dias após a emergência"
	labelSowingDepth   = "Profundidade de semeadura (cm)"
	labelHay           = "Fenação (Aptidão)"
	labelSilage        = "Ensilagem (aptidão)"
)

// Present on every cultivar Pasto Certo lists, so their absence means the page
// changed shape rather than that this cultivar lacks a value.
var requiredLabels = []string{labelCultivar, labelFertility}

// RangeValue has the details response's range shape, so admin fills its form
// from either with one converter.
type RangeValue struct {
	Lower string `json:"lower"`
	Upper string `json:"upper"`
}

// Values carries only what the page answered; JSON names match the details API.
type Values struct {
	Propagation           *string     `json:"propagation,omitempty"`
	FertilityRequirement  *int16      `json:"fertility_requirement,omitempty"`
	DroughtTolerance      *int16      `json:"drought_tolerance,omitempty"`
	WaterloggingTolerance *int16      `json:"waterlogging_tolerance,omitempty"`
	ColdTolerance         *int16      `json:"cold_tolerance,omitempty"`
	SpittlebugResistance  *int16      `json:"spittlebug_resistance,omitempty"`
	DmYieldTHaYear        *RangeValue `json:"dm_yield_t_ha_year,omitempty"`
	CrudeProteinPct       *RangeValue `json:"crude_protein_pct,omitempty"`
	StockingRateUaHa      *RangeValue `json:"stocking_rate_ua_ha,omitempty"`
	DailyGainG            *RangeValue `json:"daily_gain_g,omitempty"`
	GroundCoverSpeed      *int16      `json:"ground_cover_speed,omitempty"`
	DesiccationEase       *int16      `json:"desiccation_ease,omitempty"`
	ShadeTolerance        *int16      `json:"shade_tolerance,omitempty"`
	IntercroppingEase     *int16      `json:"intercropping_ease,omitempty"`
	SeedingRateKgSpvHa    *RangeValue `json:"seeding_rate_kg_spv_ha,omitempty"`
	TargetPlantsM2        *RangeValue `json:"target_plants_m2,omitempty"`
	SowingDepthCm         *RangeValue `json:"sowing_depth_cm,omitempty"`
	// Keyed by use: true adds it, false removes it. Pasto Certo flags only these two.
	Uses map[string]bool `json:"uses,omitempty"`
}

// Unrecognised is a value the page has but no parser could read; staff pick it.
type Unrecognised struct {
	Field string `json:"field"`
	Label string `json:"label"`
	Value string `json:"value"`
}

type Result struct {
	CommonName string `json:"common_name"`
	Cultivar   string `json:"cultivar"`
	SourceURL  string `json:"source_url"`
	Values     Values `json:"values"`
	// Field names the page has no label for: this cultivar lacks the value.
	Missing      []string       `json:"missing"`
	Unrecognised []Unrecognised `json:"unrecognised"`
}

type mapper struct {
	labels map[string]string
	result *Result
}

func (m *mapper) unrecognised(field, label string) {
	m.result.Unrecognised = append(m.result.Unrecognised, Unrecognised{Field: field, Label: label, Value: m.labels[label]})
}

func (m *mapper) scale(field, label string, dst **int16) {
	raw, ok := m.labels[label]
	if !ok {
		m.result.Missing = append(m.result.Missing, field)
		return
	}
	v, ok := parseScale(raw)
	if !ok {
		m.unrecognised(field, label)
		return
	}
	*dst = &v
}

// Daily gain alone may go negative, as in cultivar's validateDetailRanges.
var negativeAllowed = map[string]bool{"daily_gain_g": true}

// rangeOf reads one range from one or two labels (two seasons joined dry to wet).
func (m *mapper) rangeOf(field string, dst **RangeValue, labels ...string) {
	var joined *Range
	for _, label := range labels {
		raw, ok := m.labels[label]
		if !ok {
			continue
		}
		r, ok := parseRange(raw)
		if !ok || (!negativeAllowed[field] && hasNegativeEnd(r)) {
			m.unrecognised(field, label)
			return
		}
		if joined == nil {
			joined = &r
		} else {
			j := span(*joined, r)
			joined = &j
		}
	}
	if joined == nil {
		m.result.Missing = append(m.result.Missing, field)
		return
	}
	*dst = toRangeValue(*joined)
}

func hasNegativeEnd(r Range) bool {
	return (r.Lower != nil && *r.Lower < 0) || (r.Upper != nil && *r.Upper < 0)
}

func toRangeValue(r Range) *RangeValue {
	v := &RangeValue{}
	if r.Lower != nil {
		v.Lower = fmt.Sprintf("%g", *r.Lower)
	}
	if r.Upper != nil {
		v.Upper = fmt.Sprintf("%g", *r.Upper)
	}
	return v
}

func (m *mapper) flag(use, label string) {
	raw, ok := m.labels[label]
	if !ok {
		m.result.Missing = append(m.result.Missing, use)
		return
	}
	v, ok := parseFlag(raw)
	if !ok {
		m.unrecognised(use, label)
		return
	}
	if m.result.Values.Uses == nil {
		m.result.Values.Uses = map[string]bool{}
	}
	m.result.Values.Uses[use] = v
}

func collapse(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

// Map turns a page's pairs into details values. A missing required label fails
// the whole read, naming it; any other gap is reported per field, never guessed.
func Map(pageURL string, pairs []Pair) (*Result, error) {
	labels := make(map[string]string, len(pairs))
	for _, p := range pairs {
		label, value := collapse(p.Label), collapse(p.Value)
		// An empty value is a label the page shows with nothing under it.
		if label == "" || value == "" {
			continue
		}
		if _, seen := labels[label]; !seen {
			labels[label] = value
		}
	}
	for _, label := range requiredLabels {
		if _, ok := labels[label]; !ok {
			return nil, fmt.Errorf("%w: %q", myerrors.ErrPastoCertoPageUnrecognised, label)
		}
	}

	result := &Result{
		CommonName:   labels[labelCommonName],
		Cultivar:     labels[labelCultivar],
		SourceURL:    pageURL,
		Missing:      []string{},
		Unrecognised: []Unrecognised{},
	}
	m := &mapper{labels: labels, result: result}
	v := &result.Values

	if raw, ok := labels[labelPropagation]; !ok {
		result.Missing = append(result.Missing, "propagation")
	} else if p, ok := parsePropagation(raw); ok {
		v.Propagation = &p
	} else {
		m.unrecognised("propagation", labelPropagation)
	}

	m.scale("fertility_requirement", labelFertility, &v.FertilityRequirement)
	m.scale("drought_tolerance", labelDrought, &v.DroughtTolerance)
	m.scale("waterlogging_tolerance", labelWaterlogging, &v.WaterloggingTolerance)
	m.scale("cold_tolerance", labelCold, &v.ColdTolerance)
	m.scale("spittlebug_resistance", labelSpittlebug, &v.SpittlebugResistance)
	m.rangeOf("dm_yield_t_ha_year", &v.DmYieldTHaYear, labelDmYield)
	// Legumes carry one yearly protein figure instead of the two grass seasons.
	protein := []string{labelProteinDry, labelProteinWet}
	if _, dry := labels[labelProteinDry]; !dry {
		if _, wet := labels[labelProteinWet]; !wet {
			protein = []string{labelProteinYear}
		}
	}
	m.rangeOf("crude_protein_pct", &v.CrudeProteinPct, protein...)
	m.rangeOf("stocking_rate_ua_ha", &v.StockingRateUaHa, labelStockingDry, labelStockingWet)
	m.rangeOf("daily_gain_g", &v.DailyGainG, labelGainDry, labelGainWet)
	m.scale("ground_cover_speed", labelGroundCover, &v.GroundCoverSpeed)
	m.scale("desiccation_ease", labelDesiccation, &v.DesiccationEase)
	m.scale("shade_tolerance", labelShade, &v.ShadeTolerance)
	m.scale("intercropping_ease", labelIntercropping, &v.IntercroppingEase)
	m.rangeOf("seeding_rate_kg_spv_ha", &v.SeedingRateKgSpvHa, labelSeedingRate)
	m.rangeOf("target_plants_m2", &v.TargetPlantsM2, labelTargetPlants)
	m.rangeOf("sowing_depth_cm", &v.SowingDepthCm, labelSowingDepth)
	m.flag("feno", labelHay)
	m.flag("silagem", labelSilage)

	return result, nil
}
