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
	// GrowthFormInput and UsageInput are the single-language strings the staff
	// member typed, exactly as the request carried them. nil means the request
	// left the field out (leave the columns alone); a non-nil empty string
	// means the field was emptied (clear the columns). localizeDetails turns
	// them into GrowthForm and Usage, which is what the DB mappers read.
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
