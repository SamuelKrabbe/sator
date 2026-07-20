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

// ImageSummaryModel is the compact shape other domains (partner logo, brand
// logo, user avatar) embed when they LEFT JOIN images — no ID or CreatedAt,
// since those live on the owning row. Fields are pointers because the join
// is optional (the owning row's *_image_id can be null, or the image can be
// missing on an otherwise-required FK).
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
