package partner

import (
	"encoding/json"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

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
	ID          uuid.UUID                `json:"id"`
	Name        string                   `json:"name"`
	Slug        string                   `json:"slug"`
	LogoImageID uuid.UUID                `json:"logo_image_id"`
	LogoImage   *image.ImageSummaryModel `json:"logo_image,omitempty"`
	WebsiteURL  *string                  `json:"website_url,omitempty"`
	Description *string                  `json:"description,omitempty"`
	IsActive    bool                     `json:"is_active"`
	LogoPlate   string                   `json:"logo_plate"`
	CreatedAt   time.Time                `json:"created_at"`
	UpdatedAt   time.Time                `json:"updated_at"`
	Metadata    json.RawMessage          `json:"metadata,omitempty"`
}

type PartnerWithBrandsModel struct {
	Partner PartnerModel
	Brands  []PartnerBrandSummaryModel
}
