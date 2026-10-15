package brand

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type BrandCreateRequest struct {
	Name string `json:"name" validate:"required,min=1"`
	// Validated by image.ResolveLogoPlate, not a tag: the frontends branch on its code.
	LogoPlate         *string `json:"logo_plate"`
	CanSellBrs        bool    `json:"can_sell_brs"`
	IsDefaultBrsBrand bool    `json:"is_default_brs_brand"`
}

type BrandUpdateRequest struct {
	// A brand changing hands leaves every code that sells it untouched.
	PartnerID         *uuid.UUID `json:"partner_id"`
	Name              *string    `json:"name" validate:"omitempty,min=1"`
	LogoPlate         *string    `json:"logo_plate"`
	CanSellBrs        *bool      `json:"can_sell_brs"`
	IsDefaultBrsBrand *bool      `json:"is_default_brs_brand"`
}

type BrandResponse struct {
	ID                uuid.UUID                   `json:"id"`
	PartnerID         uuid.UUID                   `json:"partner_id"`
	Name              string                      `json:"name"`
	LogoImageID       uuid.UUID                   `json:"logo_image_id"`
	LogoImage         *image.ImageSummaryResponse `json:"logo_image,omitempty"`
	LogoPlate         string                      `json:"logo_plate"`
	CanSellBrs        bool                        `json:"can_sell_brs"`
	IsDefaultBrsBrand bool                        `json:"is_default_brs_brand"`
	CodesCount        int                         `json:"codes_count"`
	CreatedAt         string                      `json:"created_at"`
	UpdatedAt         string                      `json:"updated_at"`
}

type BrsBrandResponse struct {
	ID                 uuid.UUID `json:"id"`
	Name               string    `json:"name"`
	PartnerLogoImageID uuid.UUID `json:"partner_logo_image_id"`
	BrandLogoImageID   uuid.UUID `json:"brand_logo_image_id"`
	BrandLogoPlate     string    `json:"brand_logo_plate"`
}

type DefaultBrsBrandInfoResponse struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}
