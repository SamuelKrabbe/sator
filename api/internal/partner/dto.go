package partner

import (
	"encoding/json"

	"github.com/google/uuid"
)

type PartnerCreateRequest struct {
	Name        string          `json:"name"          validate:"required"`
	Slug        string          `json:"slug"          validate:"required,slug"`
	LogoImageID uuid.UUID       `json:"logo_image_id" validate:"required"`
	WebsiteURL  *string         `json:"website_url"   validate:"omitempty,httpurl"`
	Description *string         `json:"description"`
	Metadata    json.RawMessage `json:"metadata"      validate:"omitempty,json"`
}

type PartnerUpdateRequest struct {
	Name        *string         `json:"name"          validate:"omitempty,min=1"`
	Slug        *string         `json:"slug"          validate:"omitempty,slug"`
	LogoImageID *uuid.UUID      `json:"logo_image_id" validate:"omitempty"`
	WebsiteURL  *string         `json:"website_url"   validate:"omitempty,httpurl"`
	Description *string         `json:"description"`
	IsActive    *bool           `json:"is_active"`
	Metadata    json.RawMessage `json:"metadata"      validate:"omitempty,json"`
}

type ImageSummaryResponse struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

type PartnerResponse struct {
	ID          uuid.UUID             `json:"id"`
	Name        string                `json:"name"`
	Slug        string                `json:"slug"`
	LogoImageID uuid.UUID             `json:"logo_image_id"`
	LogoImage   *ImageSummaryResponse `json:"logo_image,omitempty"`
	WebsiteURL  *string               `json:"website_url,omitempty"`
	Description *string               `json:"description,omitempty"`
	IsActive    bool                  `json:"is_active"`
	CreatedAt   string                `json:"created_at"`
	UpdatedAt   string                `json:"updated_at"`
	Metadata    json.RawMessage       `json:"metadata,omitempty"`
}

type PartnerBrandSummaryResponse struct {
	ID          string `json:"id"`
	PartnerID   string `json:"partner_id"`
	Name        string `json:"name"`
	Code        string `json:"code"`
	LogoImageID string `json:"logo_image_id"`
	CreatedAt   string `json:"created_at"`
	UpdatedAt   string `json:"updated_at"`
}

type PartnerWithBrandsResponse struct {
	PartnerResponse
	Brands []PartnerBrandSummaryResponse `json:"brands"`
}

type PartnerListRequest struct {
	IsActive *bool `json:"is_active" form:"is_active"`
}
