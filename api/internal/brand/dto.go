package brand

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type BrandCreateRequest struct {
	Name string `json:"name" validate:"required,min=1"`
	// Validado por image.ResolveLogoPlate, não por tag: os frontends desviam pelo código do erro.
	LogoPlate         *string `json:"logo_plate"`
	CanSellBrs        bool    `json:"can_sell_brs"`
	IsDefaultBrsBrand bool    `json:"is_default_brs_brand"`
}

type BrandUpdateRequest struct {
	// Uma marca trocar de dono não altera nenhum código que a vende.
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
}

type DefaultBrsBrandInfoResponse struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}
