package middleware

import (
	"context"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/services"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

type contextKey string

const ClaimsKey contextKey = "claims"

func RequireAuth(authService *services.AuthService) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			cookie, err := r.Cookie("auth_token")
			if err != nil {
				utils.WriteError(w, http.StatusUnauthorized, err)
				return
			}

			claims, err := authService.ValidateToken(cookie.Value)
			if err != nil {
				utils.WriteError(w, http.StatusUnauthorized, err)
				return
			}

			ctx := context.WithValue(r.Context(), ClaimsKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

// RequireRole usage: RequireRole("admin")(next)
func RequireRole(role string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, ok := r.Context().Value(ClaimsKey).(*services.Claims)
			if !ok || claims.Role != role {
				utils.WriteError(w, http.StatusForbidden, nil)
				return
			}
			next.ServeHTTP(w, r.WithContext(r.Context()))
		})
	}
}
