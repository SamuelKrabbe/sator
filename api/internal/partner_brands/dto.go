package partnerbrands

import (
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type PartnerBrandCreateRequest struct {
	Name string `json:"name"          validate:"required,min=1"`
	Code string `json:"code"          validate:"required,numeric,len=4"`
	// Validated by image.ResolveLogoPlate, not a struct tag: the frontends branch
	// on the error code, and a tag failure carries none.
	LogoPlate         *string `json:"logo_plate"`
	CanSellBrs        bool    `json:"can_sell_brs"`
	IsDefaultBrsBrand bool    `json:"is_default_brs_brand"`
}

type PartnerBrandUpdateRequest struct {
	Name              *string `json:"name"          validate:"omitempty,min=1"`
	Code              *string `json:"code"          validate:"omitempty,numeric,len=4"`
	LogoPlate         *string `json:"logo_plate"`
	CanSellBrs        *bool   `json:"can_sell_brs"`
	IsDefaultBrsBrand *bool   `json:"is_default_brs_brand"`
	// Only consulted when the code actually changes. Absent means revoke: a code
	// rotated because it leaked must not leave the old sessions alive by default.
	RevokeSessions *bool `json:"revoke_sessions"`
}

type PartnerBrandResponse struct {
	ID                uuid.UUID                   `json:"id"`
	PartnerID         uuid.UUID                   `json:"partner_id"`
	Name              string                      `json:"name"`
	LogoImageID       uuid.UUID                   `json:"logo_image_id"`
	LogoImage         *image.ImageSummaryResponse `json:"logo_image,omitempty"`
	LogoPlate         string                      `json:"logo_plate"`
	Code              string                      `json:"code"`
	CanSellBrs        bool                        `json:"can_sell_brs"`
	IsDefaultBrsBrand bool                        `json:"is_default_brs_brand"`
	ActiveSessions    int                         `json:"active_sessions"`
	CreatedAt         string                      `json:"created_at"`
	UpdatedAt         string                      `json:"updated_at"`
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

type BrsBrandResponse struct {
	ID                 uuid.UUID `json:"id"`
	Name               string    `json:"name"`
	PartnerLogoImageID uuid.UUID `json:"partner_logo_image_id"`
	BrandLogoImageID   uuid.UUID `json:"brand_logo_image_id"`
}

// DefaultBrsBrandInfoResponse identifies whichever brand currently holds
// is_default_brs_brand, for the staff-only admin lookup.
type DefaultBrsBrandInfoResponse struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

type LoginAnalyticsBreakdownResponse struct {
	Browser    string `json:"browser"`
	Os         string `json:"os"`
	DeviceType string `json:"device_type"`
	GeoCountry string `json:"geo_country"`
	GeoState   string `json:"geo_state"`
	GeoCity    string `json:"geo_city"`
	EventCount int    `json:"event_count"`
}
