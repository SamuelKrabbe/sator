package partnerauth

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
)

type LoginRequest struct {
	Code string `json:"code"`
	// ClientTimezone is the browser's IANA zone, sent by the app as a
	// cross-check against the IP-geo guess. Optional: an older client or a
	// non-browser caller simply omits it.
	ClientTimezone string `json:"client_timezone,omitempty"`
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
