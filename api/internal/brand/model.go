package brand

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type BrandModel struct {
	ID                uuid.UUID
	PartnerID         uuid.UUID
	Name              string
	LogoImageID       uuid.UUID
	LogoImage         *image.ImageSummaryModel
	LogoPlate         string
	CanSellBrs        bool
	IsDefaultBrsBrand bool
	// Codes selling this brand, the owner's included. Read queries only.
	CodesCount int
	CreatedAt  time.Time
	UpdatedAt  time.Time
}

type DefaultBrsBrandInfoModel struct {
	ID   uuid.UUID
	Name string
}

// Whose logos watermark a BRS report: the session's brand when licensed, else the
// single designated default.
type BrsBrandModel struct {
	ID                 uuid.UUID
	Name               string
	PartnerLogoImageID uuid.UUID
	BrandLogoImageID   uuid.UUID
	BrandLogoPlate     string
}
