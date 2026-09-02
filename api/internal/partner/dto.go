package partner

import (
	"encoding/json"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	partnerbrands "github.com/SamuelKrabbe/calculadora-spv/back/internal/partner_brands"
	"github.com/google/uuid"
)

type PartnerCreateRequest struct {
	Name        string  `json:"name"          validate:"required"`
	Slug        string  `json:"slug"          validate:"required,slug"`
	WebsiteURL  *string `json:"website_url"   validate:"omitempty,httpurl"`
	Description *string `json:"description"`
	// Validated by image.ResolveLogoPlate, not a struct tag: the frontends branch
	// on the error code, and a tag failure carries none.
	LogoPlate *string         `json:"logo_plate"`
	Metadata  json.RawMessage `json:"metadata"      validate:"omitempty,json"`
}

type PartnerUpdateRequest struct {
	Name        *string         `json:"name"          validate:"omitempty,min=1"`
	Slug        *string         `json:"slug"          validate:"omitempty,slug"`
	WebsiteURL  *string         `json:"website_url"   validate:"omitempty,httpurl"`
	Description *string         `json:"description"`
	IsActive    *bool           `json:"is_active"`
	LogoPlate   *string         `json:"logo_plate"`
	Metadata    json.RawMessage `json:"metadata"      validate:"omitempty,json"`
}

type PartnerResponse struct {
	ID          uuid.UUID                   `json:"id"`
	Name        string                      `json:"name"`
	Slug        string                      `json:"slug"`
	LogoImageID uuid.UUID                   `json:"logo_image_id"`
	LogoImage   *image.ImageSummaryResponse `json:"logo_image,omitempty"`
	WebsiteURL  *string                     `json:"website_url,omitempty"`
	Description *string                     `json:"description,omitempty"`
	IsActive    bool                        `json:"is_active"`
	LogoPlate   string                      `json:"logo_plate"`
	CreatedAt   string                      `json:"created_at"`
	UpdatedAt   string                      `json:"updated_at"`
	Metadata    json.RawMessage             `json:"metadata,omitempty"`
}

type PartnerWithBrandsResponse struct {
	PartnerResponse
	Brands []partnerbrands.PartnerBrandSummaryResponse `json:"brands"`
}

type PartnerListRequest struct {
	IsActive *bool `json:"is_active" form:"is_active"`
}
