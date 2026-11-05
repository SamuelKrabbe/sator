package footer

import "github.com/google/uuid"

type FooterEntryCreateRequest struct {
	PartnerID *uuid.UUID `json:"partner_id"`
	Name      string     `json:"name"`
	// Validado por image.ResolveLogoPlate, não por tag: os frontends desviam pelo código
	// do erro, e uma falha de tag não traz nenhum.
	LogoPlate  *string `json:"logo_plate"`
	WebsiteURL *string `json:"website_url" validate:"omitempty,httpurl"`
}

type FooterEntryUpdateRequest struct {
	Name       *string `json:"name"`
	LogoPlate  *string `json:"logo_plate"`
	WebsiteURL *string `json:"website_url" validate:"omitempty,httpurl"`
}

type FooterEntryOrderRequest struct {
	IDs []uuid.UUID `json:"ids" validate:"required"`
}

type FooterEntryResponse struct {
	ID          uuid.UUID  `json:"id"`
	Position    int32      `json:"position"`
	PartnerID   *uuid.UUID `json:"partner_id"`
	Name        string     `json:"name"`
	LogoImageID uuid.UUID  `json:"logo_image_id"`
	LogoPlate   string     `json:"logo_plate"`
	WebsiteURL  *string    `json:"website_url"`
}
