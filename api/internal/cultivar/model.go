package cultivar

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/translation"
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
	// What the staff member typed. nil leaves the columns alone, a non-nil empty string
	// clears them; localizeDetails turns these into the fields the mappers read.
	GrowthFormInput             *string
	UsageInput                  *string
	GrowthForm                  *translation.Localized
	HeightCm                    *NumRange
	Usage                       *translation.Localized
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
