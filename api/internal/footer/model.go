package footer

import "github.com/google/uuid"

// A footer entry as read: a partner entry already carries its partner's live values.
type FooterEntryModel struct {
	ID          uuid.UUID
	Position    int32
	PartnerID   *uuid.UUID
	Name        string
	LogoImageID uuid.UUID
	LogoPlate   string
	WebsiteURL  *string
}
