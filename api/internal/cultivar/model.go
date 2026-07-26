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
	PmsGolden string
	PmsPodium string
	CreatedBy uuid.UUID
	UpdatedBy uuid.UUID
	CreatedAt time.Time
	UpdatedAt time.Time
	IsBrs     bool
}

type CultivarDetailsModel struct {
	ID                          uuid.UUID
	CultivarID                  uuid.UUID
	GrowthForm                  *string
	HeightCm                    *NumRange
	Usage                       *string
	RainfallMinMm               *int32
	DryMatterProteinPercent     *NumRange
	SowingDepthCm               *NumRange
	GrowthCycle                 *string
	ForageProductionTonMsHaYear *NumRange
	IndSoilFertility            *int32
	IndDigestibility            *int32
	IndPalatability             *int32
	IndDroughtTolerance         *int32
	IndColdTolerance            *int32
	IndSpittlebugTolerance      *int32
	CreatedBy                   uuid.UUID
	UpdatedBy                   uuid.UUID
	CreatedAt                   time.Time
	UpdatedAt                   time.Time
}

type CultivarWithDetailsModel struct {
	Cultivar CultivarModel
	Details  *CultivarDetailsModel
}
