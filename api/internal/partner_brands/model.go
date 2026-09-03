package partnerbrands

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/image"
	"github.com/google/uuid"
)

type PartnerBrandModel struct {
	ID                uuid.UUID                `json:"id"`
	PartnerID         uuid.UUID                `json:"partner_id"`
	Name              string                   `json:"name"`
	LogoImageID       uuid.UUID                `json:"logo_image_id"`
	LogoImage         *image.ImageSummaryModel `json:"-"`
	LogoPlate         string                   `json:"logo_plate"`
	Code              string                   `json:"code"`
	CanSellBrs        bool                     `json:"can_sell_brs"`
	IsDefaultBrsBrand bool                     `json:"is_default_brs_brand"`
	// Unexpired refresh tokens, this codebase's session record. List queries only.
	ActiveSessions int       `json:"active_sessions"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// Who holds is_default_brs_brand, so the admin UI can name the brand a toggle
// would strip it from.
type DefaultBrsBrandInfoModel struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

// Whose logos watermark a BRS report: the session's brand when licensed, else the
// single designated default.
type BrsBrandModel struct {
	ID                 uuid.UUID `json:"id"`
	Name               string    `json:"name"`
	PartnerLogoImageID uuid.UUID `json:"partner_logo_image_id"`
	BrandLogoImageID   uuid.UUID `json:"brand_logo_image_id"`
}

// One browser/OS/device/location bucket of a brand's login history, and its count.
type LoginAnalyticsBreakdownModel struct {
	Browser    string
	Os         string
	DeviceType string
	GeoCountry string
	GeoState   string
	GeoCity    string
	EventCount int
}
