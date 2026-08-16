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

// Embedded by partner, brand and user responses — import it, don't redeclare it.
type ImageSummaryResponse struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

// A short-lived presigned GET for a private object.
type ImageURLResponse struct {
	URL       string `json:"url"`
	ExpiresAt string `json:"expires_at"`
}

// Resolves many ids in one round trip, instead of one request per grid logo.
type BatchImageURLRequest struct {
	IDs []uuid.UUID `json:"ids" validate:"required,min=1,max=200"`
}
