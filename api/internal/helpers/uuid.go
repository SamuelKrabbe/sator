package helpers

import (
	"net/http"

	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func ParseUUID(r *http.Request) (uuid.UUID, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		return uuid.UUID{}, myerrors.ErrIDRequired
	}
	parsed, err := uuid.Parse(idStr)
	if err != nil {
		return uuid.UUID{}, myerrors.ErrInvalidID
	}
	return parsed, nil
}

func UUIDToPgUUID(id uuid.UUID) pgtype.UUID {
	return pgtype.UUID{Bytes: id, Valid: id != uuid.Nil}
}

// UUIDPtrToStringPtr converte um UUID anulável (ex.: FK opcional como avatar_image_id)
// em string anulável para os DTOs de resposta JSON.
func UUIDPtrToStringPtr(id *uuid.UUID) *string {
	if id == nil {
		return nil
	}
	s := id.String()
	return &s
}
