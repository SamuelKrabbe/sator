package image

import "github.com/google/uuid"

type CreateImageRequest struct {
	StorageKey string `json:"storage_key" validate:"required"`
	MimeType   string `json:"mime_type"   validate:"required"`
	Width      int32  `json:"width"       validate:"required,gt=0"`
	Height     int32  `json:"height"      validate:"required,gt=0"`
	Hash       string `json:"hash"        validate:"required,len=64"`
}

type ImageResponse struct {
	ID         string `json:"id"`
	StorageKey string `json:"storage_key"`
	MimeType   string `json:"mime_type"`
	Width      int32  `json:"width"`
	Height     int32  `json:"height"`
	Hash       string `json:"hash"`
	CreatedAt  string `json:"created_at"`
}

// ImageSummaryResponse is what partner/partner_brands/user embed for their
// logo_image/avatar_image fields — import this instead of redeclaring it.
type ImageSummaryResponse struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

// ImageURLResponse is returned by GET /images/{id}/url — a short-lived
// presigned download URL for a private storage object.
type ImageURLResponse struct {
	URL       string `json:"url"`
	ExpiresAt string `json:"expires_at"`
}

// BatchImageURLRequest is the body for POST /images/batch-urls — resolving
// many image IDs to presigned URLs in one round trip, instead of one request
// per image (e.g. every logo in a partner grid).
type BatchImageURLRequest struct {
	IDs []uuid.UUID `json:"ids" validate:"required,min=1,max=200"`
}
