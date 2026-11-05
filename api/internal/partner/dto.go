package partner

import (
	"encoding/json"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type PartnerCreateRequest struct {
	Name        string  `json:"name"          validate:"required"`
	Slug        string  `json:"slug"          validate:"required,slug"`
	WebsiteURL  *string `json:"website_url"   validate:"omitempty,httpurl"`
	Description *string `json:"description"`
	// Validado por image.ResolveLogoPlate, não por tag de struct: os frontends decidem
	// pelo código do erro, e uma falha de tag não traz nenhum.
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

type PartnerListRequest struct {
	IsActive *bool `json:"is_active" form:"is_active"`
}
