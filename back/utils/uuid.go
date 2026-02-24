package utils

import (
	"errors"
	"net/http"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"
)

func ParseUUID(r *http.Request) (pgtype.UUID, error) {
	parsed, err := uuid.Parse(r.PathValue("id"))
	if err != nil {
		return pgtype.UUID{}, errors.New("invalid UUID")
	}
	var pgID pgtype.UUID
	copy(pgID.Bytes[:], parsed[:])
	pgID.Valid = true
	return pgID, nil
}
