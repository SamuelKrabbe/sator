package partnerauth

import (
	"time"

	"github.com/google/uuid"
)

type AuthBrandModel struct {
	ID        uuid.UUID
	PartnerID uuid.UUID
	LogoUrl   string
	Name      string
	Code      string
	CreatedAt time.Time
	UpdatedAt time.Time
}
