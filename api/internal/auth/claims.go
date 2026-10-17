package auth

import (
	"context"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// Lives here because partner_brands/auth already imports this package, and
// RequireActivePartner needs to compare against it too.
const PartnerBrandSubjectType = "partner_brand"

// Here for the same reason: internal/user deletes staff tokens and cannot import
// user/auth, which imports it.
const StaffSubjectType = "user"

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
