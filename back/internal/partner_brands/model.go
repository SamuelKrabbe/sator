package partnerbrands

import (
	"time"

	"github.com/google/uuid"
)

type PartnerBrandModel struct {
	ID        uuid.UUID `json:"id"`
	PartnerID uuid.UUID `json:"partner_id"`
	Name      string    `json:"name"`
	LogoURL   string    `json:"logo_url"`
	Code      string    `json:"code"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
}
