package cultivar

type NumericRangeRequest struct {
	Lower *string `json:"lower"`
	Upper *string `json:"upper"`
}

type NumericRangeResponse struct {
	Lower string `json:"lower"`
	Upper string `json:"upper"`
}

// Response carries every locale plus the one the staff member typed, so the edit
// form reloads the original words. Requests stay one plain string, never per-locale.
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
	// Only the binomial is stored; genus and label resolve at map time, so app/ renders
	// the grouped select from its offline cache with no extra request.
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
	RainfallMinMm               *float64             `json:"rainfall_min_mm"`
	DryMatterProteinPercent     *NumericRangeRequest `json:"dry_matter_protein_percent"`
	SowingDepthCm               *NumericRangeRequest `json:"sowing_depth_cm"`
	GrowthCycle                 *string              `json:"growth_cycle"`
	ForageProductionTonMsHaYear *NumericRangeRequest `json:"forage_production_ton_ms_ha_year"`
	IndSoilFertility            *float64             `json:"ind_soil_fertility"`
	IndDigestibility            *float64             `json:"ind_digestibility"`
	IndPalatability             *float64             `json:"ind_palatability"`
	IndDroughtTolerance         *float64             `json:"ind_drought_tolerance"`
	IndColdTolerance            *float64             `json:"ind_cold_tolerance"`
	IndSpittlebugTolerance      *float64             `json:"ind_spittlebug_tolerance"`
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
