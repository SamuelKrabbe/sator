package myerrors

import (
	"errors"
	"net/http"
	"testing"
)

func TestHTTPStatus(t *testing.T) {
	tests := []struct {
		err  error
		want int
	}{
		// 400
		{ErrCultivarNameRequired, http.StatusBadRequest},
		{ErrCultivarIDRequired, http.StatusBadRequest},
		{ErrIndicatorOutOfRange, http.StatusBadRequest},
		{ErrIDRequired, http.StatusBadRequest},
		{ErrInvalidID, http.StatusBadRequest},
		{ErrMissingFields, http.StatusBadRequest},
		{ErrInvalidTokenFmt, http.StatusBadRequest},
		{ErrBrandCodeRequired, http.StatusBadRequest},
		{ErrInvalidBrandCode, http.StatusBadRequest},
		{ErrBrandCodeLength, http.StatusBadRequest},
		{ErrPartnerNameAndSlugRequired, http.StatusBadRequest},
		{ErrPartnerNameRequired, http.StatusBadRequest},
		{ErrPartnerSlugRequired, http.StatusBadRequest},
		{ErrPartnerLogoRequired, http.StatusBadRequest},
		{ErrBrandNameRequired, http.StatusBadRequest},
		{ErrEmailRequired, http.StatusBadRequest},
		{ErrInvalidEmail, http.StatusBadRequest},
		{ErrLastSuperuser, http.StatusBadRequest},
		{ErrPasswordRequired, http.StatusBadRequest},
		{ErrPasswordTooShort, http.StatusBadRequest},
		{ErrImageDimensionsTooLarge, http.StatusBadRequest},

		// 401
		{ErrUnauthenticated, http.StatusUnauthorized},
		{ErrInvalidToken, http.StatusUnauthorized},
		{ErrInvalidInviteToken, http.StatusUnauthorized},
		{ErrInvalidResetToken, http.StatusUnauthorized},
		{ErrInvalidRefreshToken, http.StatusUnauthorized},
		{ErrInvalidTokenClaims, http.StatusUnauthorized},
		{ErrUnexpectedSignMethod, http.StatusUnauthorized},
		{ErrInvalidCredentials, http.StatusUnauthorized},
		{ErrSubjectTypeMismatch, http.StatusUnauthorized},

		// 403
		{ErrForbidden, http.StatusForbidden},
		{ErrCannotRemoveSuperuser, http.StatusForbidden},

		// 404
		{ErrCultivarNotFound, http.StatusNotFound},
		{ErrCultivarDetailsNotFound, http.StatusNotFound},
		{ErrPartnerNotFound, http.StatusNotFound},
		{ErrBrandNotFound, http.StatusNotFound},
		{ErrUserNotFound, http.StatusNotFound},
		{ErrImageNotFound, http.StatusNotFound},
		{ErrNoBrsBrandConfigured, http.StatusNotFound},

		// 409
		{ErrBrandCodeUnavailable, http.StatusConflict},
		{ErrCultivarNameUnavailable, http.StatusConflict},
		{ErrCultivarExists, http.StatusConflict},
		{ErrSlugUnavailable, http.StatusConflict},
		{ErrEmailUnavailable, http.StatusConflict},
		{ErrImageInUse, http.StatusConflict},
		{ErrImageHashExists, http.StatusConflict},
		{ErrAlreadySuperuser, http.StatusConflict},

		// 429
		{ErrRateLimitExceeded, http.StatusTooManyRequests},
		{ErrPasswordResetRateLimitExceeded, http.StatusTooManyRequests},

		// 500: not explicitly mapped, falls through to the default case
		{ErrEnvVarsMissing, http.StatusInternalServerError},
		{ErrPasswordHash, http.StatusInternalServerError},
		{ErrNoBrandCodeSuggestion, http.StatusInternalServerError},
		{errors.New("some brand new unmapped error"), http.StatusInternalServerError},
	}

	for _, tt := range tests {
		t.Run(tt.err.Error(), func(t *testing.T) {
			if got := HTTPStatus(tt.err); got != tt.want {
				t.Errorf("HTTPStatus(%v) = %d, want %d", tt.err, got, tt.want)
			}
		})
	}
}

func TestHTTPStatus_WrappedError(t *testing.T) {
	wrapped := errors.New("context: " + ErrCultivarNotFound.Error())
	// errors.Is requires %w wrapping, not string concatenation — this
	// confirms HTTPStatus relies on errors.Is (identity), not message match.
	if got := HTTPStatus(wrapped); got != http.StatusInternalServerError {
		t.Fatalf("plain string-wrapped error should NOT match via errors.Is, got %d", got)
	}
}
