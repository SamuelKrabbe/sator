package cultivar

type NumericRangeRequest struct {
	Lower *string `json:"lower"`
	Upper *string `json:"upper"`
}

type NumericRangeResponse struct {
	Lower string `json:"lower"`
	Upper string `json:"upper"`
}

// LocalizedText is the response shape of a staff-entered free-text field:
// every locale the apps render, plus the one the staff member actually typed
// so the admin edit form can reload the original words. Requests stay a plain
// *string — the admin sends one string in one language and the backend decides
// where it lands, so per-locale input can never bypass detection.
type LocalizedText struct {
	PT         string `json:"pt"`
	EN         string `json:"en"`
	ES         string `json:"es"`
	SourceLang string `json:"source_lang"`
}

type CultivarResponse struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	CreatedBy string `json:"created_by"`
	UpdatedBy string `json:"updated_by"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
	IsBrs     bool   `json:"is_brs"`
	// Species is the stored binomial; the other two are resolved from
	// SpeciesList at map time and never stored, so app/ can render the grouped
	// select from the cultivar payload it already caches offline, with no
	// second request and no DB_VERSION bump.
	Species      *string `json:"species"`
	SpeciesGenus *string `json:"species_genus"`
	SpeciesLabel *string `json:"species_label"`
}

type CultivarCreateRequest struct {
	Name    string  `json:"name"`
	IsBrs   bool    `json:"is_brs"`
	Species *string `json:"species"`
}

type CultivarUpdateRequest struct {
	Name    *string `json:"name"`
	IsBrs   *bool   `json:"is_brs"`
	Species *string `json:"species"`
}

type CultivarDetailsRequest struct {
	GrowthForm                  *string              `json:"growth_form"`
	HeightCm                    *NumericRangeRequest `json:"height_cm"`
	Usage                       *string              `json:"usage"`
	RainfallMinMm               *int32               `json:"rainfall_min_mm"`
	DryMatterProteinPercent     *NumericRangeRequest `json:"dry_matter_protein_percent"`
	SowingDepthCm               *NumericRangeRequest `json:"sowing_depth_cm"`
	GrowthCycle                 *string              `json:"growth_cycle"`
	ForageProductionTonMsHaYear *NumericRangeRequest `json:"forage_production_ton_ms_ha_year"`
	IndSoilFertility            *int32               `json:"ind_soil_fertility"`
	IndDigestibility            *int32               `json:"ind_digestibility"`
	IndPalatability             *int32               `json:"ind_palatability"`
	IndDroughtTolerance         *int32               `json:"ind_drought_tolerance"`
	IndColdTolerance            *int32               `json:"ind_cold_tolerance"`
	IndSpittlebugTolerance      *int32               `json:"ind_spittlebug_tolerance"`
}

type CultivarDetailsResponse struct {
	ID                          string                `json:"id"`
	CultivarID                  string                `json:"cultivar_id"`
	GrowthForm                  LocalizedText         `json:"growth_form"`
	HeightCm                    *NumericRangeResponse `json:"height_cm"`
	Usage                       LocalizedText         `json:"usage"`
	RainfallMinMm               *int32                `json:"rainfall_min_mm"`
	DryMatterProteinPercent     *NumericRangeResponse `json:"dry_matter_protein_percent"`
	SowingDepthCm               *NumericRangeResponse `json:"sowing_depth_cm"`
	GrowthCycle                 *string               `json:"growth_cycle"`
	ForageProductionTonMsHaYear *NumericRangeResponse `json:"forage_production_ton_ms_ha_year"`
	IndSoilFertility            *int32                `json:"ind_soil_fertility"`
	IndDigestibility            *int32                `json:"ind_digestibility"`
	IndPalatability             *int32                `json:"ind_palatability"`
	IndDroughtTolerance         *int32                `json:"ind_drought_tolerance"`
	IndColdTolerance            *int32                `json:"ind_cold_tolerance"`
	IndSpittlebugTolerance      *int32                `json:"ind_spittlebug_tolerance"`
	CreatedBy                   string                `json:"created_by"`
	UpdatedBy                   string                `json:"updated_by"`
	CreatedAt                   string                `json:"created_at"`
	UpdatedAt                   string                `json:"updated_at"`
}

type CultivarWithDetailsResponse struct {
	CultivarResponse
	Details *CultivarDetailsResponse `json:"details"`
}
