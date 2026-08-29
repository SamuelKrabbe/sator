package image

import (
	"time"

	"github.com/google/uuid"
)

// ImageModel is a full row from the images table.
type ImageModel struct {
	ID         uuid.UUID
	StorageKey string
	MimeType   string
	Width      int32
	Height     int32
	Hash       string
	CreatedAt  time.Time
}

// What other domains embed when they LEFT JOIN images. Pointers because the join is
// optional: the id can be null, or dangle on an otherwise-required FK.
type ImageSummaryModel struct {
	StorageKey string
	MimeType   string
	Width      *int32
	Height     *int32
	Hash       *string
}

// PresignedURL is a resolved download URL for an image, paired with when it expires.
type PresignedURL struct {
	URL       string
	ExpiresAt time.Time
}
