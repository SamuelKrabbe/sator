package auth

import (
	"context"
	"errors"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type contextKey string

const ClaimsKey contextKey = "claims"

// RequireAuth validates the access token found in the first of cookieNames
// present on the request. Staff and brand sessions use different cookie
// names (see userauth/partnerauth AuthCookieName) precisely so that a staff
// session in one app and a brand session in another, open in the same
// browser against the same API host, never overwrite each other's cookie.
func RequireAuth(authService *AuthService, cookieNames ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			var token string
			found := false
			for _, name := range cookieNames {
				if cookie, err := r.Cookie(name); err == nil {
					token = cookie.Value
					found = true
					break
				}
			}
			if !found {
				helpers.WriteError(w, http.StatusUnauthorized, errors.New("authentication required"))
				return
			}
			claims, err := authService.ValidateAccessToken(token)
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, err)
				return
			}
			ctx := context.WithValue(r.Context(), ClaimsKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func CorsMiddleware(allowedOrigins []string) func(http.Handler) http.Handler {
	allowed := make(map[string]bool, len(allowedOrigins))
	for _, o := range allowedOrigins {
		allowed[o] = true
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if origin == "" {
				next.ServeHTTP(w, r)
				return
			}

			w.Header().Add("Vary", "Origin")
			if !allowed[origin] {
				http.Error(w, "CORS origin not allowed", http.StatusForbidden)
				return
			}

			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			if r.Method == http.MethodOptions {
				w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
				w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
				w.Header().Set("Access-Control-Max-Age", "86400")
				w.WriteHeader(http.StatusNoContent)
				return
			}

			next.ServeHTTP(w, r)
		})
	}
}

func CSRFProtect(allowedOrigins []string) func(http.Handler) http.Handler {
	allowed := make(map[string]bool, len(allowedOrigins))
	for _, o := range allowedOrigins {
		allowed[o] = true
	}
	unsafeMethods := map[string]bool{
		http.MethodPost:   true,
		http.MethodPut:    true,
		http.MethodPatch:  true,
		http.MethodDelete: true,
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if !unsafeMethods[r.Method] {
				next.ServeHTTP(w, r)
				return
			}
			origin := r.Header.Get("Origin")
			if origin == "" || !allowed[origin] {
				helpers.WriteError(w, http.StatusForbidden, errors.New("csrf: origin not allowed"))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

// RequireSubjectType restricts a route to sessions whose token subject_type
// is one of the given values. Must run after RequireAuth, which is what
// puts Claims in the request context. Both staff (user) and partner-brand
// sessions are signed with the same JWT secret (they share the generic
// auth.AuthService), so without this check a brand session obtained with a
// guessed 4-digit code could call any staff-only route.
func RequireSubjectType(types ...string) func(http.Handler) http.Handler {
	allowed := make(map[string]bool, len(types))
	for _, t := range types {
		allowed[t] = true
	}

	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, err := GetClaimsFromContext(r.Context())
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, err)
				return
			}
			if !allowed[claims.SubjectType] {
				helpers.WriteError(w, http.StatusForbidden, errors.New("forbidden: insufficient permissions for this resource"))
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func GetClaimsFromContext(ctx context.Context) (*Claims, error) {
	claims, ok := ctx.Value(ClaimsKey).(*Claims)
	if !ok || claims == nil {
		return nil, myerrors.ErrUnauthenticated
	}
	return claims, nil
}
