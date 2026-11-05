package partnerauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type LoginRequest struct {
	Code string `json:"code"`
	// Fuso IANA do navegador, conferido com o palpite do geo por IP. Opcional.
	ClientTimezone string `json:"client_timezone,omitempty"`
}

type AuthBrandResponse struct {
	ID          string                      `json:"id"`
	PartnerID   string                      `json:"partner_id"`
	BrandID     string                      `json:"brand_id"`
	LogoImageID string                      `json:"logo_image_id"`
	LogoImage   *image.ImageSummaryResponse `json:"logo_image,omitempty"`
	LogoPlate   string                      `json:"logo_plate"`
	Name        string                      `json:"name"`
	Code        string                      `json:"code"`
	CanSellBrs  bool                        `json:"can_sell_brs"`
	CreatedAt   time.Time                   `json:"created_at"`
}
