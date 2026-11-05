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
	CreatedBy string `json:"created_by"`
	UpdatedBy string `json:"updated_by"`
	CreatedAt string `json:"created_at"`
	UpdatedAt string `json:"updated_at"`
	IsBrs     bool   `json:"is_brs"`
	// Só o binômio é gravado; gênero e rótulo resolvem no mapper, e app/ monta o select
	// agrupado a partir do cache offline sem outra requisição.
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

// CultivarDetailsRequest recebe escalas e contagens como float64 para um decimal chegar a
// wholeNumber e ganhar erro com código, em vez de falhar o decode com um 400 cru.
type CultivarDetailsRequest struct {
	Uses                  []string               `json:"uses"`
	GrowthCycle           *string                `json:"growth_cycle"`
	Propagation           *string                `json:"propagation"`
	FertilityRequirement  *float64               `json:"fertility_requirement"`
	DroughtTolerance      *float64               `json:"drought_tolerance"`
	WaterloggingTolerance *float64               `json:"waterlogging_tolerance"`
	ColdTolerance         *float64               `json:"cold_tolerance"`
	SpittlebugResistance  *float64               `json:"spittlebug_resistance"`
	DmYieldTHaYear        *NumericRangeRequest   `json:"dm_yield_t_ha_year"`
	CrudeProteinPct       *NumericRangeRequest   `json:"crude_protein_pct"`
	StockingRateUaHa      *NumericRangeRequest   `json:"stocking_rate_ua_ha"`
	DailyGainG            *NumericRangeRequest   `json:"daily_gain_g"`
	GroundCoverSpeed      *float64               `json:"ground_cover_speed"`
	DesiccationEase       *float64               `json:"desiccation_ease"`
	ShadeTolerance        *float64               `json:"shade_tolerance"`
	IntercroppingEase     *float64               `json:"intercropping_ease"`
	SeedingRateKgSpvHa    *NumericRangeRequest   `json:"seeding_rate_kg_spv_ha"`
	TargetPlantsM2        *NumericRangeRequest   `json:"target_plants_m2"`
	SowingDepthCm         *NumericRangeRequest   `json:"sowing_depth_cm"`
	Sources               []DetailsSourceRequest `json:"sources"`
}

type DetailsSourceRequest struct {
	Type      *string `json:"type"`
	Title     *string `json:"title"`
	URL       *string `json:"url"`
	CheckedOn *string `json:"checked_on"`
}

type DetailsSourceResponse struct {
	Type      string  `json:"type"`
	Title     *string `json:"title"`
	URL       *string `json:"url"`
	CheckedOn *string `json:"checked_on"`
}

type CultivarDetailsResponse struct {
	ID                    string                  `json:"id"`
	CultivarID            string                  `json:"cultivar_id"`
	Uses                  []string                `json:"uses"`
	GrowthCycle           *string                 `json:"growth_cycle"`
	Propagation           *string                 `json:"propagation"`
	FertilityRequirement  *int16                  `json:"fertility_requirement"`
	DroughtTolerance      *int16                  `json:"drought_tolerance"`
	WaterloggingTolerance *int16                  `json:"waterlogging_tolerance"`
	ColdTolerance         *int16                  `json:"cold_tolerance"`
	SpittlebugResistance  *int16                  `json:"spittlebug_resistance"`
	DmYieldTHaYear        *NumericRangeResponse   `json:"dm_yield_t_ha_year"`
	CrudeProteinPct       *NumericRangeResponse   `json:"crude_protein_pct"`
	StockingRateUaHa      *NumericRangeResponse   `json:"stocking_rate_ua_ha"`
	DailyGainG            *NumericRangeResponse   `json:"daily_gain_g"`
	GroundCoverSpeed      *int16                  `json:"ground_cover_speed"`
	DesiccationEase       *int16                  `json:"desiccation_ease"`
	ShadeTolerance        *int16                  `json:"shade_tolerance"`
	IntercroppingEase     *int16                  `json:"intercropping_ease"`
	SeedingRateKgSpvHa    *NumericRangeResponse   `json:"seeding_rate_kg_spv_ha"`
	TargetPlantsM2        *NumericRangeResponse   `json:"target_plants_m2"`
	SowingDepthCm         *NumericRangeResponse   `json:"sowing_depth_cm"`
	Sources               []DetailsSourceResponse `json:"sources"`
	CreatedBy             string                  `json:"created_by"`
	UpdatedBy             string                  `json:"updated_by"`
	CreatedAt             string                  `json:"created_at"`
	UpdatedAt             string                  `json:"updated_at"`
}

type CultivarWithDetailsResponse struct {
	CultivarResponse
	Details *CultivarDetailsResponse `json:"details"`
}
