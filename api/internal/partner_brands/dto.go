package partnerbrands

import "github.com/google/uuid"

type PartnerBrandCreateRequest struct {
	PartnerID uuid.UUID `json:"partner_id" validate:"required"`
	BrandID   uuid.UUID `json:"brand_id"   validate:"required"`
	Code      string    `json:"code"       validate:"required,numeric,len=4"`
	IsTest    bool      `json:"is_test"`
}

// PartnerBrandUpdateRequest nunca muda o vendedor: um código dado à loja errada é apagado,
// para suas sessões não migrarem entre lojas.
type PartnerBrandUpdateRequest struct {
	BrandID *uuid.UUID `json:"brand_id"`
	Code    *string    `json:"code" validate:"omitempty,numeric,len=4"`
	// Só consultado quando o código muda de fato. Ausente significa revogar: um código
	// rotacionado por vazamento não pode deixar as sessões antigas vivas por padrão.
	RevokeSessions *bool `json:"revoke_sessions"`
	IsTest         *bool `json:"is_test"`
}

type PartnerBrandResponse struct {
	ID             uuid.UUID `json:"id"`
	PartnerID      uuid.UUID `json:"partner_id"`
	BrandID        uuid.UUID `json:"brand_id"`
	Code           string    `json:"code"`
	IsTest         bool      `json:"is_test"`
	ActiveSessions int       `json:"active_sessions"`
	CreatedAt      string    `json:"created_at"`
	UpdatedAt      string    `json:"updated_at"`
}

type UnlockResponse struct {
	UnlockedUntil string `json:"unlocked_until"`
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
