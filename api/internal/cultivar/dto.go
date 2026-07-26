package cultivar

type NumericRangeRequest struct {
	Lower *string `json:"lower"`
	Upper *string `json:"upper"`
}

type NumericRangeResponse struct {
	Lower string `json:"lower"`
	Upper string `json:"upper"`
}

type CultivarResponse struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	PmsGolden string `json:"pms_golden"`
	PmsPodium string `json:"pms_podium"`
	CreatedBy string `json:"created_by"`
	UpdatedBy string `json:"updated_by"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
	IsBrs     bool   `json:"is_brs"`
}

type CultivarCreateRequest struct {
	Name      string `json:"name"`
	PmsGolden string `json:"pms_golden"`
	PmsPodium string `json:"pms_podium"`
	IsBrs     bool   `json:"is_brs"`
}

type CultivarUpdateRequest struct {
	Name      *string `json:"name"`
	PmsGolden *string `json:"pms_golden"`
	PmsPodium *string `json:"pms_podium"`
	IsBrs     *bool   `json:"is_brs"`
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
	GrowthForm                  *string               `json:"growth_form"`
	HeightCm                    *NumericRangeResponse `json:"height_cm"`
	Usage                       *string               `json:"usage"`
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
