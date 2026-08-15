package myerrors

import (
	"errors"
	"net/http"
)

var (
	ErrUnexpectedSignMethod           = errors.New("unexpected signing method")
	ErrInvalidToken                   = errors.New("invalid or expired token")
	ErrInvalidInviteToken             = errors.New("invalid or expired invite token")
	ErrInvalidResetToken              = errors.New("invalid or expired reset token")
	ErrInvalidRefreshToken            = errors.New("invalid or expired refresh token")
	ErrInvalidTokenClaims             = errors.New("invalid token claims")
	ErrInvalidTokenFmt                = errors.New("invalid token format")
	ErrMissingFields                  = errors.New("token and password are required")
	ErrUnauthenticated                = errors.New("unauthenticated")
	ErrInvalidCredentials             = errors.New("invalid credentials")
	ErrPasswordHash                   = errors.New("failed to hash password")
	ErrRateLimitExceeded              = errors.New("too many login attempts. please try again later")
	ErrPasswordResetRateLimitExceeded = errors.New("too many password reset attempts. please try again later")
	ErrSubjectTypeMismatch            = errors.New("token subject type mismatch for this authentication service")
	ErrPasswordTooShort               = errors.New("password must be at least 8 characters long")

	ErrIDRequired = errors.New("id path parameter is required")
	ErrInvalidID  = errors.New("invalid id format")

	ErrCultivarNameRequired    = errors.New("cultivar name is required")
	ErrCultivarNameUnavailable = errors.New("cultivar name already in use by another cultivar")
	ErrCultivarExists          = errors.New("cultivar already exists")
	ErrCultivarNotFound        = errors.New("cultivar not found")
	ErrCultivarIDRequired      = errors.New("cultivar_id is required")

	ErrCultivarDetailsNotFound = errors.New("cultivar details not found")
	ErrIndicatorOutOfRange     = errors.New("indicator must be between 0 and 20")
	ErrInvalidSpecies          = errors.New("species is not in the supported list")

	ErrSlugUnavailable            = errors.New("slug already in use")
	ErrPartnerNameRequired        = errors.New("partner name is required")
	ErrPartnerSlugRequired        = errors.New("partner slug is required")
	ErrPartnerLogoRequired        = errors.New("partner logo is required")
	ErrPartnerNotFound            = errors.New("partner not found")
	ErrPartnerNameAndSlugRequired = errors.New("name and slug are required")

	ErrBrandCodeUnavailable       = errors.New("brand code already in use")
	ErrNoBrandCodeSuggestion      = errors.New("could not suggest an available partner brand code")
	ErrBrandNotFound              = errors.New("partner brand not found")
	ErrBrandCodeRequired          = errors.New("code path parameter is required")
	ErrInvalidBrandCode           = errors.New("invalid brand code")
	ErrBrandCodeLength            = errors.New("brand code must be exactly 4 digits")
	ErrBrandNameRequired          = errors.New("brand name is required")
	ErrPartnerInactive            = errors.New("partner is not active")
	ErrNoBrsBrandConfigured       = errors.New("no brand is configured to sell BRS cultivars")
	ErrDefaultBrsBrandMustSellBrs = errors.New("a default BRS brand must be licensed to sell BRS cultivars")

	ErrEnvVarsMissing = errors.New("superuser not set and environment variables missing")

	ErrUserNotFound           = errors.New("user not found")
	ErrEmailUnavailable       = errors.New("email already in use")
	ErrEmailRequired          = errors.New("email is required")
	ErrInvalidEmail           = errors.New("invalid email address")
	ErrCannotRemoveSuperuser  = errors.New("only a superuser can remove their own status or account, not a peer")
	ErrLastSuperuser          = errors.New("cannot remove the last remaining superuser")
	ErrAlreadySuperuser       = errors.New("user is already a superuser")
	ErrForbidden              = errors.New("forbidden: insufficient permissions")
	ErrPasswordRequired       = errors.New("password is required")
	ErrInviteOriginNotAllowed = errors.New("appURL is not an allowed invite origin")

	ErrImageNotFound           = errors.New("image not found")
	ErrImageInUse              = errors.New("image is still referenced by a partner, brand, or user and cannot be deleted")
	ErrImageHashExists         = errors.New("an image with this hash already exists")
	ErrImageDimensionsTooLarge = errors.New("image dimensions exceed the maximum allowed size")

	ErrFeedbackDeliveryFailed = errors.New("failed to deliver feedback email")

	// Saving cultivar detail text now depends on DeepL, so an upstream outage
	// fails the save. 502 says that accurately — the failure is upstream, not a
	// bug in this service — and matches ErrFeedbackDeliveryFailed's treatment
	// of Resend.
	//
	// It buys the client nothing beyond the status, though: helpers.WriteError
	// masks every status >= 500, and 502 is one, so the message below is
	// replaced with "internal server error" and any code is blanked before the
	// response is written. A frontend therefore cannot branch on a
	// machine-readable code for this error the way the project's other domain
	// errors allow; the 502 itself is the only signal that survives. Anything
	// richer would mean narrowing that mask, which governs every 5xx in this
	// API and is not this error's decision to make.
	ErrTranslationFailed = errors.New("failed to translate cultivar text")

	ErrStandardNotFound        = errors.New("standard not found")
	ErrStandardNameRequired    = errors.New("standard name is required")
	ErrStandardNameUnavailable = errors.New("a standard with this name already exists for this brand")
	ErrSourceStandardRequired  = errors.New("a source standard is required for copy and share")
	ErrSourceStandardNotFound  = errors.New("source standard not found")
	ErrInvalidStandardSource   = errors.New("invalid standard source mode")
	ErrPmsNotPositive          = errors.New("pms must be greater than zero")
)

func HTTPStatus(err error) int {
	switch {
	// 400 Bad Request: Client syntax, malformed data, or missing required fields
	case errors.Is(err, ErrCultivarNameRequired),
		errors.Is(err, ErrCultivarIDRequired),
		errors.Is(err, ErrIndicatorOutOfRange),
		errors.Is(err, ErrInvalidSpecies),
		errors.Is(err, ErrIDRequired),
		errors.Is(err, ErrInvalidID),
		errors.Is(err, ErrMissingFields),
		errors.Is(err, ErrInvalidTokenFmt),
		errors.Is(err, ErrBrandCodeRequired),
		errors.Is(err, ErrInvalidBrandCode),
		errors.Is(err, ErrBrandCodeLength),
		errors.Is(err, ErrPartnerNameAndSlugRequired),
		errors.Is(err, ErrPartnerNameRequired),
		errors.Is(err, ErrPartnerSlugRequired),
		errors.Is(err, ErrPartnerLogoRequired),
		errors.Is(err, ErrBrandNameRequired),
		errors.Is(err, ErrEmailRequired),
		errors.Is(err, ErrInvalidEmail),
		errors.Is(err, ErrLastSuperuser),
		errors.Is(err, ErrPasswordRequired),
		errors.Is(err, ErrPasswordTooShort),
		errors.Is(err, ErrImageDimensionsTooLarge),
		errors.Is(err, ErrInviteOriginNotAllowed),
		errors.Is(err, ErrDefaultBrsBrandMustSellBrs),
		errors.Is(err, ErrStandardNameRequired),
		errors.Is(err, ErrSourceStandardRequired),
		errors.Is(err, ErrInvalidStandardSource),
		errors.Is(err, ErrPmsNotPositive):
		return http.StatusBadRequest

	// 401 Unauthorized: Authentication failures
	case errors.Is(err, ErrUnauthenticated),
		errors.Is(err, ErrInvalidToken),
		errors.Is(err, ErrInvalidInviteToken),
		errors.Is(err, ErrInvalidResetToken),
		errors.Is(err, ErrInvalidRefreshToken),
		errors.Is(err, ErrInvalidTokenClaims),
		errors.Is(err, ErrUnexpectedSignMethod),
		errors.Is(err, ErrInvalidCredentials),
		errors.Is(err, ErrSubjectTypeMismatch):
		return http.StatusUnauthorized

	// 403 Forbidden: Authorization / permission failures
	case errors.Is(err, ErrForbidden),
		errors.Is(err, ErrPartnerInactive),
		errors.Is(err, ErrCannotRemoveSuperuser):
		return http.StatusForbidden

	// 404 Not Found: Requested resource does not exist
	case errors.Is(err, ErrCultivarNotFound),
		errors.Is(err, ErrCultivarDetailsNotFound),
		errors.Is(err, ErrPartnerNotFound),
		errors.Is(err, ErrBrandNotFound),
		errors.Is(err, ErrUserNotFound),
		errors.Is(err, ErrImageNotFound),
		errors.Is(err, ErrNoBrsBrandConfigured),
		errors.Is(err, ErrStandardNotFound),
		errors.Is(err, ErrSourceStandardNotFound):
		return http.StatusNotFound

	// 409 Conflict: Resource state conflicts (e.g., uniqueness constraints)
	case errors.Is(err, ErrBrandCodeUnavailable),
		errors.Is(err, ErrCultivarNameUnavailable),
		errors.Is(err, ErrCultivarExists),
		errors.Is(err, ErrSlugUnavailable),
		errors.Is(err, ErrEmailUnavailable),
		errors.Is(err, ErrImageInUse),
		errors.Is(err, ErrImageHashExists),
		errors.Is(err, ErrAlreadySuperuser),
		errors.Is(err, ErrStandardNameUnavailable):
		return http.StatusConflict

	// 429 Too Many Requests: rate limiter tripped
	case errors.Is(err, ErrRateLimitExceeded),
		errors.Is(err, ErrPasswordResetRateLimitExceeded):
		return http.StatusTooManyRequests

	// 502 Bad Gateway: an upstream dependency (e.g. Resend, DeepL) failed
	case errors.Is(err, ErrFeedbackDeliveryFailed),
		errors.Is(err, ErrTranslationFailed):
		return http.StatusBadGateway

	// 500 Internal Server Error: Catch-all for database errors, bugs, or unhandled states
	default:
		return http.StatusInternalServerError
	}
}
