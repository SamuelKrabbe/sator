package partnerauth

import (
	"time"
)

type LoginRequest struct {
	Code string `json:"code"`
}

type AuthBrandResponse struct {
	ID        string    `json:"id"`
	PartnerID string    `json:"partner_id"`
	LogoUrl   string    `json:"logo_url"`
	Name      string    `json:"name"`
	Code      string    `json:"code"`
	CreatedAt time.Time `json:"created_at"`
}
