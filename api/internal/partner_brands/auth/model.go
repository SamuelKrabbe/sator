package partnerauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type AuthBrandModel struct {
	ID          uuid.UUID
	PartnerID   uuid.UUID
	BrandID     uuid.UUID
	LogoImageID uuid.UUID
	LogoPlate   string
	LogoImage   *image.ImageSummaryModel
	Name        string
	Code        string
	CanSellBrs  bool
	CreatedAt   time.Time
	UpdatedAt   time.Time
}
