package pastocerto

import (
	"fmt"
	"strings"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

// Pair é uma variável como a página a mostra.
type Pair struct {
	Tab   string `json:"tab"`
	Label string `json:"label"`
	Value string `json:"value"`
}

// Rótulos exatamente como o Pasto Certo os mostra em 2026-10-20, espaços colapsados.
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

// Presentes em toda cultivar que o Pasto Certo lista, então sua ausência indica que a página
// mudou de formato, não que falta o valor nesta cultivar.
var requiredLabels = []string{labelCultivar, labelFertility}

// RangeValue tem o formato de faixa da resposta de detalhes, para o admin preencher o formulário
// a partir de qualquer um com um só conversor.
type RangeValue struct {
	Lower string `json:"lower"`
	Upper string `json:"upper"`
}

// Values traz só o que a página respondeu; os nomes JSON batem com a API de detalhes.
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
	// Chave por uso: true adiciona, false remove. O Pasto Certo só marca estes dois.
	Uses map[string]bool `json:"uses,omitempty"`
}

// Unrecognised é um valor que a página tem mas nenhum parser leu; o staff escolhe.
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
	// Nomes de campo sem rótulo na página: esta cultivar não tem o valor.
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

// Só o ganho diário pode ser negativo, como em validateDetailRanges de cultivar.
var negativeAllowed = map[string]bool{"daily_gain_g": true}

// rangeOf lê uma faixa de um ou dois rótulos (duas estações unidas da seca às águas).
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

// Map transforma os pares de uma página em valores de detalhes. Um rótulo obrigatório ausente
// reprova a leitura toda, nomeando-o; qualquer outra lacuna é informada por campo, nunca adivinhada.
func Map(pageURL string, pairs []Pair) (*Result, error) {
	labels := make(map[string]string, len(pairs))
	for _, p := range pairs {
		label, value := collapse(p.Label), collapse(p.Value)
		// Um valor vazio é um rótulo que a página mostra sem nada embaixo.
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
	// Leguminosas trazem um número anual de proteína em vez das duas estações do capim.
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
