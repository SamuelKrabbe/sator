package partner

import (
	"encoding/json"

	"github.com/google/uuid"
)

type CreatePartnerRequest struct {
	Name        string          `json:"name"         validate:"required"`
	Slug        string          `json:"slug"         validate:"required,slug"`
	LogoURL     string          `json:"logo_url"     validate:"required,url"`
	WebsiteURL  *string         `json:"website_url"  validate:"omitempty,url"`
	Description *string         `json:"description"`
	IsActive    bool            `json:"is_active"`
	Metadata    json.RawMessage `json:"metadata"     validate:"omitempty,json"`
}

type UpdatePartnerRequest struct {
	Name        *string         `json:"name"         validate:"omitempty,min=1"`
	Slug        *string         `json:"slug"         validate:"omitempty,slug"`
	LogoURL     *string         `json:"logo_url"     validate:"omitempty,url"`
	WebsiteURL  *string         `json:"website_url"  validate:"omitempty,url"`
	Description *string         `json:"description"`
	IsActive    *bool           `json:"is_active"`
	Metadata    json.RawMessage `json:"metadata"     validate:"omitempty,json"`
}

type PartnerResponse struct {
	ID          uuid.UUID       `json:"id"`
	Name        string          `json:"name"`
	Slug        string          `json:"slug"`
	LogoURL     string          `json:"logo_url"`
	WebsiteURL  *string         `json:"website_url,omitempty"`
	Description *string         `json:"description,omitempty"`
	IsActive    bool            `json:"is_active"`
	CreatedAt   string          `json:"created_at"`
	UpdatedAt   string          `json:"updated_at"`
	Metadata    json.RawMessage `json:"metadata,omitempty"`
}

// ListPartnersRequest holds pagination + filter params.
type ListPartnersRequest struct {
	IsActive *bool  `json:"is_active" form:"is_active"`
	Page     int    `json:"page"      form:"page"      validate:"min=1"`
	PageSize int    `json:"page_size" form:"page_size" validate:"min=1,max=100"`
	Search   string `json:"search"    form:"search"`
}
