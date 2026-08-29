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

// Wire contract, not prose: app/ branches on this to force a sign-out. Renaming
// it silently breaks that branch — the two literals are separately maintained.
const CodePartnerInactive = "partner_inactive"

// Same wire contract as CodePartnerInactive, for the sign-out staff triggered.
const CodeSessionsRevoked = "sessions_revoked"

// The SSE frame only reaches a live stream, so this is what actually ends a
// backgrounded or offline session: an access token minted before the revoke is
// refused for its whole remaining life. A missing iat fails closed.
func tokenPredatesRevoke(issuedAt *jwt.NumericDate, revokedAt *time.Time) bool {
	if revokedAt == nil {
		return false
	}
	if issuedAt == nil {
		return true
	}
	// Both sides are second-precision — the column is written truncated — so a
	// sign-in inside the revoke's own second is kept, not killed.
	return issuedAt.Time.Before(*revokedAt)
}

// Composed rather than folded into RequireAuth, which is cookie-generic and has no
// DB access — the staff path never needs this query.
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

			guard, err := q.GetBrandSessionGuardByID(r.Context(), brandID)
			if err != nil {
				// The brand behind a valid token no longer resolves — fail closed.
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
