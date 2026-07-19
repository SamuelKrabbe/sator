package partnerauth

import (
	"time"
)

type LoginRequest struct {
	Code string `json:"code"`
}

type BrandLogoImageResponse struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

type AuthBrandResponse struct {
	ID        string                  `json:"id"`
	PartnerID string                  `json:"partner_id"`
	LogoImage *BrandLogoImageResponse `json:"logo_image,omitempty"`
	Name      string                  `json:"name"`
	Code      string                  `json:"code"`
	CreatedAt time.Time               `json:"created_at"`
}
