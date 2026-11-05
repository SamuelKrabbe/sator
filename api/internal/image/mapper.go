package image

import (
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
)

func ToResponse(m ImageModel) ImageResponse {
	return ImageResponse{
		ID:         m.ID.String(),
		StorageKey: m.StorageKey,
		MimeType:   m.MimeType,
		Width:      m.Width,
		Height:     m.Height,
		Hash:       m.Hash,
		CreatedAt:  m.CreatedAt.Format(time.RFC3339),
	}
}

func ToResponses(models []ImageModel) []ImageResponse {
	responses := make([]ImageResponse, len(models))
	for i, m := range models {
		responses[i] = ToResponse(m)
	}
	return responses
}

func ToSummaryResponse(m *ImageSummaryModel) *ImageSummaryResponse {
	if m == nil {
		return nil
	}
	return &ImageSummaryResponse{
		StorageKey: m.StorageKey,
		MimeType:   m.MimeType,
		Width:      m.Width,
		Height:     m.Height,
		Hash:       m.Hash,
	}
}

func FromDB(row sqlc.Image) ImageModel {
	return ImageModel{
		ID:         row.ID,
		StorageKey: row.StorageKey,
		MimeType:   row.MimeType,
		Width:      row.Width,
		Height:     row.Height,
		Hash:       row.Hash,
		CreatedAt:  row.CreatedAt,
	}
}

func FromDBList(rows []sqlc.Image) []ImageModel {
	models := make([]ImageModel, len(rows))
	for i, row := range rows {
		models[i] = FromDB(row)
	}
	return models
}

// SummaryFromJoinFields recebe as cinco colunas do join já desembrulhadas; cada domínio as
// apelida com prefixo próprio. Nil é sem imagem: não definida ou FK pendente.
func SummaryFromJoinFields(
	storageKey, mimeType *string,
	width, height *int32,
	hash *string,
) *ImageSummaryModel {
	if storageKey == nil || *storageKey == "" {
		return nil
	}
	var mime string
	if mimeType != nil {
		mime = *mimeType
	}
	return &ImageSummaryModel{
		StorageKey: *storageKey,
		MimeType:   mime,
		Width:      width,
		Height:     height,
		Hash:       hash,
	}
}
