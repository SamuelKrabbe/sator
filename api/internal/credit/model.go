package credit

import "github.com/google/uuid"

// A credit as read: a partner credit already carries its partner's live values.
type CreditModel struct {
	ID          uuid.UUID
	Position    int32
	PartnerID   *uuid.UUID
	Name        string
	LogoImageID uuid.UUID
	LogoPlate   string
	WebsiteURL  *string
}
