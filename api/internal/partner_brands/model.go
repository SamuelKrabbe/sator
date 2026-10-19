package partnerbrands

import (
	"time"

	"github.com/google/uuid"
)

// A partner selling a brand, and the code that proves it. The brand session's subject.
type PartnerBrandModel struct {
	ID        uuid.UUID
	PartnerID uuid.UUID
	BrandID   uuid.UUID
	Code      string
	// Staff's own testing: reports leave it out, and deleting it deletes its report history.
	IsTest bool
	// Unexpired refresh tokens, this codebase's session record. Read queries only.
	ActiveSessions int
	CreatedAt      time.Time
	UpdatedAt      time.Time
}

// One browser/OS/device/location bucket of a code's login history, and its count.
type LoginAnalyticsBreakdownModel struct {
	Browser    string
	Os         string
	DeviceType string
	GeoCountry string
	GeoState   string
	GeoCity    string
	EventCount int
}
