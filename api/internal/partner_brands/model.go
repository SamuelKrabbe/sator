package partnerbrands

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type PartnerBrandModel struct {
	ID          uuid.UUID                `json:"id"`
	PartnerID   uuid.UUID                `json:"partner_id"`
	Name        string                   `json:"name"`
	LogoImageID uuid.UUID                `json:"logo_image_id"`
	LogoImage   *image.ImageSummaryModel `json:"-"`
	Code        string                   `json:"code"`
	CreatedAt   time.Time                `json:"created_at"`
	UpdatedAt   time.Time                `json:"updated_at"`
}
