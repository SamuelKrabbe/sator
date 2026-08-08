package auth

import (
	"net/http"

	"github.com/google/uuid"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/db/sqlc"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

// Wire contract, not prose: app/ branches on this to force a sign-out. Renaming
// it silently breaks that branch — the two literals are separately maintained.
const CodePartnerInactive = "partner_inactive"

// Kept out of RequireAuth deliberately: RequireAuth is cookie-generic, shared by
// both auth systems, and has no DB access. Composing instead of widening keeps
// the staff path free of a query it can never need.
func RequireActivePartner(q sqlc.Querier) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, err := GetClaimsFromContext(r.Context())
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrUnauthenticated)
				return
			}

			// `protected` admits staff sessions too, and they have no partner.
			if claims.SubjectType != PartnerBrandSubjectType {
				next.ServeHTTP(w, r)
				return
			}

			brandID, err := uuid.Parse(claims.SubjectID)
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidTokenClaims)
				return
			}

			active, err := q.GetPartnerActiveByBrandID(r.Context(), brandID)
			if err != nil {
				// The brand behind a valid token no longer resolves — fail closed.
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, CodePartnerInactive)
				return
			}
			if !active {
				helpers.WriteErrorCode(w, http.StatusForbidden, myerrors.ErrPartnerInactive, CodePartnerInactive)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}
