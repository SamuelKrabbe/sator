package image

import (
	"time"

	"github.com/google/uuid"
)

// ImageModel é uma linha completa da tabela images.
type ImageModel struct {
	ID         uuid.UUID
	StorageKey string
	MimeType   string
	Width      int32
	Height     int32
	Hash       string
	CreatedAt  time.Time
}

// ImageSummaryModel é o que outros domínios embutem ao fazer LEFT JOIN em images. Ponteiros
// porque o join é opcional: o id pode ser null ou pender numa FK obrigatória.
type ImageSummaryModel struct {
	StorageKey string
	MimeType   string
	Width      *int32
	Height     *int32
	Hash       *string
}

// PresignedURL é uma URL de download resolvida de uma imagem, com sua expiração.
type PresignedURL struct {
	URL       string
	ExpiresAt time.Time
}
