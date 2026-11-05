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

// ImageSummaryResponse é embutido nas respostas de parceiro, marca e usuário — importe, não redeclare.
type ImageSummaryResponse struct {
	StorageKey string  `json:"storage_key"`
	MimeType   string  `json:"mime_type"`
	Width      *int32  `json:"width,omitempty"`
	Height     *int32  `json:"height,omitempty"`
	Hash       *string `json:"hash,omitempty"`
}

// ImageURLResponse é um GET pré-assinado de vida curta para um objeto privado.
type ImageURLResponse struct {
	URL       string `json:"url"`
	ExpiresAt string `json:"expires_at"`
}

// BatchImageURLRequest resolve vários ids numa ida, em vez de uma requisição por logo da grade.
type BatchImageURLRequest struct {
	IDs []uuid.UUID `json:"ids" validate:"required,min=1,max=200"`
}
