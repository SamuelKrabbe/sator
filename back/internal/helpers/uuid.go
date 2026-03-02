package helpers

import (
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func ParseUUID(r *http.Request) (uuid.UUID, error) {
	idStr := r.PathValue("id")
	if idStr == "" {
		return uuid.UUID{}, errors.New("id is required")
	}
	parsed, err := uuid.Parse(idStr)
	if err != nil {
		return uuid.UUID{}, errors.New("invalid UUID")
	}
	return parsed, nil
}

func UUIDToPgUUID(id uuid.UUID) pgtype.UUID {
	return pgtype.UUID{Bytes: id, Valid: id != uuid.Nil}
}
