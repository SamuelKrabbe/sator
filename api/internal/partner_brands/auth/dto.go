package partnerauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type LoginRequest struct {
	Code string `json:"code"`
}

type AuthBrandResponse struct {
	ID          string                      `json:"id"`
	PartnerID   string                      `json:"partner_id"`
	LogoImageID string                      `json:"logo_image_id"`
	LogoImage   *image.ImageSummaryResponse `json:"logo_image,omitempty"`
	Name        string                      `json:"name"`
	Code        string                      `json:"code"`
	CreatedAt   time.Time                   `json:"created_at"`
}
