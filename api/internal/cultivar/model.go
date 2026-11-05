package cultivar

import (
	"time"

	"github.com/google/uuid"
)

type NumRange struct {
	Lower *float64
	Upper *float64
}

type CultivarModel struct {
	ID        uuid.UUID
	Name      string
	CreatedBy uuid.UUID
	UpdatedBy uuid.UUID
	CreatedAt time.Time
	UpdatedAt time.Time
	IsBrs     bool
	Species   *string
}

type CultivarDetailsModel struct {
	ID         uuid.UUID
	CultivarID uuid.UUID
	Uses       []string
	// growth_cycle e sowing_depth_cm são os únicos campos mantidos do modelo antigo.
	GrowthCycle           *string
	Propagation           *string
	FertilityRequirement  *int16
	DroughtTolerance      *int16
	WaterloggingTolerance *int16
	ColdTolerance         *int16
	SpittlebugResistance  *int16
	DmYieldTHaYear        *NumRange
	CrudeProteinPct       *NumRange
	StockingRateUaHa      *NumRange
	DailyGainG            *NumRange
	GroundCoverSpeed      *int16
	DesiccationEase       *int16
	ShadeTolerance        *int16
	IntercroppingEase     *int16
	SeedingRateKgSpvHa    *NumRange
	TargetPlantsM2        *NumRange
	SowingDepthCm         *NumRange
	Sources               []DetailsSource
	CreatedBy             uuid.UUID
	UpdatedBy             uuid.UUID
	CreatedAt             time.Time
	UpdatedAt             time.Time
}

// DetailsSource é gravada num único array jsonb em ordem de precedência; CheckedOn é um
// YYYY-MM-DD validado.
type DetailsSource struct {
	Type      string  `json:"type"`
	Title     *string `json:"title,omitempty"`
	URL       *string `json:"url,omitempty"`
	CheckedOn *string `json:"checked_on,omitempty"`
}

type CultivarWithDetailsModel struct {
	Cultivar CultivarModel
	Details  *CultivarDetailsModel
}
