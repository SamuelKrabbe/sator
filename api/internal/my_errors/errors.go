package myerrors

import "errors"

var (
	ErrUnexpectedSignMethod = errors.New("unexpected signing method")
	ErrInvalidToken         = errors.New("invalid or expired token")
	ErrInvalidInviteToken   = errors.New("invalid or expired invite token")
	ErrInvalidRefreshToken  = errors.New("invalid or expired refresh token")
	ErrInvalidTokenClaims   = errors.New("invalid token claims")
	ErrInvalidTokenFmt      = errors.New("invalid token format")
	ErrMissingFields        = errors.New("token and password are required")
	ErrUnauthenticated      = errors.New("unauthenticated")

	// Cultivar
	ErrNameRequired       = errors.New("name is required")
	ErrNameUnavailable    = errors.New("name already in use by another cultivar")
	ErrCultivarExists     = errors.New("cultivar already exists")
	ErrCultivarNotFound   = errors.New("cultivar not found")
	ErrCultivarIDRequired = errors.New("cultivar_id is required")

	// Helpers
	ErrIDRequired = errors.New("id path parameter is required")
	ErrInvalidID  = errors.New("invalid id format")

	// Partner
	ErrSlugUnavailable       = errors.New("slug already in use")
	ErrPartnerNotFound       = errors.New("partner not found")
	ErrBrandCodeUnavailable  = errors.New("brand code already in use")
	ErrNoBrandCodeSuggestion = errors.New("could not suggest an available partner brand code")
	ErrBrandNotFound         = errors.New("partner brand not found")
	ErrBrandCodeRequired     = errors.New("code path parameter is required")
)
