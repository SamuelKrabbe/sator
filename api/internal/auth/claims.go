package auth

import (
	"context"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// Declared here, not in internal/partner_brands/auth, because that package
// already imports internal/auth — importing back would be a cycle. Middleware
// in this package (RequireActivePartner) needs to compare against it too.
const PartnerBrandSubjectType = "partner_brand"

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
