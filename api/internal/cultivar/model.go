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
	// growth_cycle and sowing_depth_cm are the only fields kept from the old model.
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
	Source                *string
	SourceTitle           *string
	SourceURL             *string
	SourceCheckedOn       *time.Time
	CreatedBy             uuid.UUID
	UpdatedBy             uuid.UUID
	CreatedAt             time.Time
	UpdatedAt             time.Time
}

type CultivarWithDetailsModel struct {
	Cultivar CultivarModel
	Details  *CultivarDetailsModel
}
