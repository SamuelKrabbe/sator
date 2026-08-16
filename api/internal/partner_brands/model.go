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
	Code              string                   `json:"code"`
	CanSellBrs        bool                     `json:"can_sell_brs"`
	IsDefaultBrsBrand bool                     `json:"is_default_brs_brand"`
	// ActiveSessions counts this brand's unexpired refresh tokens — the
	// codebase's own session record. Populated by the list queries only;
	// single-brand reads leave it zero.
	ActiveSessions int       `json:"active_sessions"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// DefaultBrsBrandInfoModel is the minimal identity of whichever brand
// currently holds is_default_brs_brand, surfaced to staff so the admin UI
// can show which brand a checkbox toggle would take the title away from.
type DefaultBrsBrandInfoModel struct {
	ID   uuid.UUID `json:"id"`
	Name string    `json:"name"`
}

// BrsBrandModel is the brand whose logos watermark a BRS (EMBRAPA-restricted)
// cultivar report: either the requesting session's own brand, when licensed
// to sell BRS, or the single designated default brand otherwise.
type BrsBrandModel struct {
	ID                 uuid.UUID `json:"id"`
	Name               string    `json:"name"`
	PartnerLogoImageID uuid.UUID `json:"partner_logo_image_id"`
	BrandLogoImageID   uuid.UUID `json:"brand_logo_image_id"`
}

// LoginAnalyticsBreakdownModel is one aggregated bucket of a brand's login
// history: a distinct browser/OS/device/location combination and how many
// logins fell into it.
type LoginAnalyticsBreakdownModel struct {
	Browser    string
	Os         string
	DeviceType string
	GeoCountry string
	GeoState   string
	GeoCity    string
	EventCount int
}
