package partner

import (
	"encoding/json"
	"time"

	"github.com/google/uuid"
)

type ImageSummaryModel struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

type PartnerBrandSummaryModel struct {
	ID          uuid.UUID `json:"id"`
	PartnerID   uuid.UUID `json:"partner_id"`
	Name        string    `json:"name"`
	Code        string    `json:"code"`
	LogoImageID uuid.UUID `json:"logo_image_id"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type PartnerModel struct {
	ID          uuid.UUID          `json:"id"`
	Name        string             `json:"name"`
	Slug        string             `json:"slug"`
	LogoImageID uuid.UUID          `json:"logo_image_id"`
	LogoImage   *ImageSummaryModel `json:"logo_image,omitempty"`
	WebsiteURL  *string            `json:"website_url,omitempty"`
	Description *string            `json:"description,omitempty"`
	IsActive    bool               `json:"is_active"`
	CreatedAt   time.Time          `json:"created_at"`
	UpdatedAt   time.Time          `json:"updated_at"`
	Metadata    json.RawMessage    `json:"metadata,omitempty"`
}

type PartnerWithBrandsModel struct {
	Partner PartnerModel
	Brands  []PartnerBrandSummaryModel
}
