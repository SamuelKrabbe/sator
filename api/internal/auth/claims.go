package auth

import (
	"context"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

// PartnerBrandSubjectType fica aqui porque partner_brands/auth já importa este
// pacote e RequireActivePartner também compara com ele.
const PartnerBrandSubjectType = "partner_brand"

// StaffSubjectType fica aqui pelo mesmo motivo: internal/user apaga tokens de staff
// e não pode importar user/auth, que importa este pacote.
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
