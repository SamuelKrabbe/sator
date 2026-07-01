package partnerbrands

import (
	"github.com/google/uuid"
)

type CreatePartnerBrandRequest struct {
	PartnerID uuid.UUID `json:"partner_id" validate:"required"`
	Name      string    `json:"name"       validate:"required,min=1"`
	LogoURL   string    `json:"logo_url"   validate:"required,httpurl"`
	Code      string    `json:"code"       validate:"required,numeric,len=4"`
}

type UpdatePartnerBrandRequest struct {
	Name    *string `json:"name"       validate:"omitempty,min=1"`
	LogoURL *string `json:"logo_url"   validate:"omitempty,httpurl"`
	Code    *string `json:"code"       validate:"omitempty,numeric,len=4"`
}

type PartnerBrandResponse struct {
	ID        uuid.UUID `json:"id"`
	PartnerID uuid.UUID `json:"partner_id"`
	Name      string    `json:"name"`
	LogoURL   string    `json:"logo_url"`
	Code      string    `json:"code"`
	CreatedAt string    `json:"created_at"`
	UpdatedAt string    `json:"updated_at"`
}
