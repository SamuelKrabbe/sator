package auth

import (
	"context"
	"errors"
	"net/http"
	"slices"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type contextKey string

const ClaimsKey contextKey = "claims"

// Staff and brand sessions use different cookie names, and one browser can hold
// both: the session issued to the request's Origin wins, then the first usable one.
func RequireAuth(authService *AuthService, cookieNames ...string) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			claims, err := sessionFor(authService, r, cookieNames)
			if err != nil {
				helpers.WriteError(w, http.StatusUnauthorized, err)
				return
			}
			ctx := context.WithValue(r.Context(), ClaimsKey, claims)
			next.ServeHTTP(w, r.WithContext(ctx))
		})
	}
}

func sessionFor(authService *AuthService, r *http.Request, cookieNames []string) (*Claims, error) {
	origin := r.Header.Get("Origin")
	var fallback *Claims
	err := errors.New("authentication required")
	for _, name := range cookieNames {
		cookie, cerr := r.Cookie(name)
		if cerr != nil {
			continue
		}
		claims, verr := authService.ValidateAccessToken(cookie.Value)
		if verr != nil {
			err = verr
			continue
		}
		if origin == "" || len(claims.Audience) == 0 {
			if fallback == nil {
				fallback = claims
			}
			continue
		}
		if slices.Contains(claims.Audience, origin) {
			return claims, nil
		}
		// Issued to the other app: a 401 makes this one refresh its own session.
		err = myerrors.ErrInvalidToken
	}
	if fallback != nil {
		return fallback, nil
	}
	return nil, err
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
			// Not safelisted, and the app stamps cached data with it.
			w.Header().Set("Access-Control-Expose-Headers", "Date")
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

// Runs after RequireAuth. Both systems sign with one JWT secret, so this is what
// keeps a guessed 4-digit brand code off staff routes.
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
