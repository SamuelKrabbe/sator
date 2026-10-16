package credit

import "github.com/google/uuid"

type CreditCreateRequest struct {
	PartnerID *uuid.UUID `json:"partner_id"`
	Name      string     `json:"name"`
	// Validated by image.ResolveLogoPlate, not a struct tag: the frontends branch on
	// the error code, and a tag failure carries none.
	LogoPlate  *string `json:"logo_plate"`
	WebsiteURL *string `json:"website_url" validate:"omitempty,httpurl"`
}

type CreditUpdateRequest struct {
	Name       *string `json:"name"`
	LogoPlate  *string `json:"logo_plate"`
	WebsiteURL *string `json:"website_url" validate:"omitempty,httpurl"`
}

type CreditOrderRequest struct {
	IDs []uuid.UUID `json:"ids" validate:"required"`
}

type CreditResponse struct {
	ID          uuid.UUID  `json:"id"`
	Position    int32      `json:"position"`
	PartnerID   *uuid.UUID `json:"partner_id"`
	Name        string     `json:"name"`
	LogoImageID uuid.UUID  `json:"logo_image_id"`
	LogoPlate   string     `json:"logo_plate"`
	WebsiteURL  *string    `json:"website_url"`
}
