package auth

import (
	"context"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

type Claims struct {
	SubjectID   string `json:"subject_id"`
	SubjectType string `json:"subject_type"`
	IsSuperuser bool   `json:"is_superuser"`
	jwt.RegisteredClaims
}

func GetSubjectIDFromContext(ctx context.Context) (uuid.UUID, error) {
	claims, err := GetClaimsFromContext(ctx)
	if err != nil {
		return uuid.UUID{}, err
	}
	return uuid.Parse(claims.SubjectID)
}
