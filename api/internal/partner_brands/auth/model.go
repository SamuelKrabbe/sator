package partnerauth

import (
	"time"

	"github.com/google/uuid"
)

type BrandLogoImageModel struct {
	StorageKey string
	MimeType   string
	Width      *int32
	Height     *int32
	Hash       *string
}

type AuthBrandModel struct {
	ID          uuid.UUID
	PartnerID   uuid.UUID
	LogoImageID uuid.UUID
	LogoImage   *BrandLogoImageModel
	Name        string
	Code        string
	CreatedAt   time.Time
	UpdatedAt   time.Time
}
