package auth

import (
	"net/http"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

// CodePartnerInactive é contrato de wire, não texto: app/ desvia nele para forçar o logout.
// Renomear quebra esse desvio em silêncio — os dois literais são mantidos à parte.
const CodePartnerInactive = "partner_inactive"

// CodeSessionsRevoked é o mesmo contrato de CodePartnerInactive, para o logout disparado pelo staff.
const CodeSessionsRevoked = "sessions_revoked"

// O frame SSE só chega a streams vivos; isto encerra uma sessão em segundo plano ou offline
// recusando todo access token emitido antes da revogação. Sem iat, falha fechado.
func tokenPredatesRevoke(issuedAt *jwt.NumericDate, revokedAt *time.Time) bool {
	if revokedAt == nil {
		return false
	}
	if issuedAt == nil {
		return true
	}
	// Os dois lados têm precisão de segundo — a coluna é gravada truncada —, então um login
	// no mesmo segundo da revogação é mantido.
	return issuedAt.Time.Before(*revokedAt)
}

// RequireActivePartner é composto à parte, não embutido em RequireAuth, que é genérico
// de cookie e não acessa o banco — o caminho de staff nunca precisa desta consulta.
func RequireActivePartner(q sqlc.Querier) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, err := GetClaimsFromContext(r.Context())
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrUnauthenticated)
				return
			}

			// `protected` também admite sessões de staff, e elas não têm parceiro.
			if claims.SubjectType != PartnerBrandSubjectType {
				next.ServeHTTP(w, r)
				return
			}

			brandID, err := uuid.Parse(claims.SubjectID)
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidTokenClaims)
				return
			}

			guard, err := q.GetBrandSessionGuardByID(r.Context(), brandID)
			if err != nil {
				// A marca por trás de um token válido não resolve mais — falha fechado.
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, CodePartnerInactive)
				return
			}
			if !guard.IsActive {
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, CodePartnerInactive)
				return
			}
			if tokenPredatesRevoke(claims.IssuedAt, guard.SessionsRevokedAt) {
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrSessionsRevoked, CodeSessionsRevoked)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
