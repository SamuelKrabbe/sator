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
	ErrInvalidCurrentPassword         = errors.New("current password is incorrect")
	ErrCurrentPasswordRateLimited     = errors.New("too many incorrect current-password attempts. please try again later")

	ErrIDRequired = errors.New("id path parameter is required")
	ErrInvalidID  = errors.New("invalid id format")

	ErrCultivarNameRequired    = errors.New("cultivar name is required")
	ErrCultivarNameUnavailable = errors.New("cultivar name already in use by another cultivar")
	ErrCultivarExists          = errors.New("cultivar already exists")
	ErrCultivarNotFound        = errors.New("cultivar not found")
	ErrCultivarIDRequired      = errors.New("cultivar_id is required")

	ErrCultivarDetailsNotFound = errors.New("cultivar details not found")
	ErrScaleOutOfRange         = errors.New("scale value must be between 1 and 5")
	ErrInvalidSpecies          = errors.New("species is not in the supported list")
	ErrCultivarDetailsExists   = errors.New("this cultivar already has details")
	ErrRangeInverted           = errors.New("range lower bound must not exceed its upper bound")
	ErrIntegerRequired         = errors.New("value must be a whole number")
	ErrRangeNegative           = errors.New("range must not be negative")
	ErrPercentOutOfRange       = errors.New("percentage must not exceed 100")
	ErrInvalidOption           = errors.New("value is not one of the allowed options")
	ErrInvalidDate             = errors.New("date must be YYYY-MM-DD")
	ErrInvalidSourceURL        = errors.New("source url must be an http or https link")
	ErrSourceTitleTooLong      = errors.New("source title is too long")
	ErrTooManySources          = errors.New("a cultivar cites at most 10 sources")

	ErrSlugUnavailable            = errors.New("slug already in use")
	ErrPartnerNameRequired        = errors.New("partner name is required")
	ErrPartnerSlugRequired        = errors.New("partner slug is required")
	ErrPartnerLogoRequired        = errors.New("partner logo is required")
	ErrPartnerNotFound            = errors.New("partner not found")
	ErrPartnerNameAndSlugRequired = errors.New("name and slug are required")

	ErrBrandCodeUnavailable       = errors.New("brand code already in use")
	ErrNoBrandCodeSuggestion      = errors.New("could not suggest an available partner brand code")
	ErrBrandNotFound              = errors.New("brand not found")
	ErrPartnerBrandNotFound       = errors.New("code not found")
	ErrPartnerBrandExists         = errors.New("this partner already has a code for this brand")
	ErrNotTestCode                = errors.New("only a test code can be unlocked")
	ErrBrandResold                = errors.New("another partner still sells this brand")
	ErrBrandCodeRequired          = errors.New("code path parameter is required")
	ErrInvalidBrandCode           = errors.New("invalid brand code")
	ErrBrandCodeLength            = errors.New("brand code must be exactly 4 digits")
	ErrBrandNameRequired          = errors.New("brand name is required")
	ErrPartnerInactive            = errors.New("partner is not active")
	ErrSessionsRevoked            = errors.New("this brand's sessions were ended by staff")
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
	ErrUserNotPending         = errors.New("user has no pending invite")

	ErrImageNotFound           = errors.New("image not found")
	ErrImageInUse              = errors.New("image is still referenced by a partner, brand, or user and cannot be deleted")
	ErrImageHashExists         = errors.New("an image with this hash already exists")
	ErrImageDimensionsTooLarge = errors.New("image dimensions exceed the maximum allowed size")
	ErrInvalidLogoPlate        = errors.New("logo plate must be either light or dark")

	ErrFooterFull              = errors.New("the footer holds at most 4 entries")
	ErrPartnerAlreadyInFooter  = errors.New("this partner is already in the footer")
	ErrPartnerInFooter         = errors.New("this partner is in the footer; remove it from the footer first")
	ErrFooterEntryNotFound     = errors.New("footer entry not found")
	ErrFooterEntryIsPartner    = errors.New("a partner entry is edited through its partner")
	ErrFooterOrderMismatch     = errors.New("the order must list every footer entry exactly once")
	ErrFooterEntryNameRequired = errors.New("footer entry name is required")
	ErrFooterEntryLogoRequired = errors.New("footer entry logo is required")
	ErrFooterEntryShapeInvalid = errors.New("a partner entry takes no name, site, plate or logo")

	ErrFeedbackDeliveryFailed = errors.New("failed to deliver feedback email")

	ErrPastoCertoURLInvalid       = errors.New("the link must be a Pasto Certo cultivar page, https://www.pastocerto.com/details/...")
	ErrReaderUnavailable          = errors.New("the Pasto Certo reader is unavailable")
	ErrPastoCertoNotLoaded        = errors.New("the Pasto Certo page did not load in time")
	ErrPastoCertoUnreachable      = errors.New("the Pasto Certo site did not answer")
	ErrPastoCertoPageUnrecognised = errors.New("the Pasto Certo page lacks an expected label")

	ErrLegalAcceptanceNotFound = errors.New("no acceptance recorded for this document version")

	ErrInvalidNegotiation  = errors.New("invalid negotiation")
	ErrInvalidReportQuery  = errors.New("invalid report query")
	ErrNegotiationNotFound = errors.New("negotiation not found")
	ErrNegotiationIDTaken  = errors.New("negotiation id belongs to another code")
	ErrInvalidUsagePing    = errors.New("invalid usage ping")

	ErrStandardNotFound        = errors.New("standard not found")
	ErrStandardNameRequired    = errors.New("standard name is required")
	ErrStandardNameUnavailable = errors.New("a standard with this name already exists for this brand")
	ErrSourceStandardRequired  = errors.New("a source standard is required for copy and share")
	ErrSourceStandardNotFound  = errors.New("source standard not found")
	ErrInvalidStandardSource   = errors.New("invalid standard source mode")
	ErrPmsNotPositive          = errors.New("pms must be greater than zero")
	ErrPmsOutOfRange           = errors.New("pms must be below 10,000,000")
	ErrPmsTooPrecise           = errors.New("pms accepts at most three decimal places")
)

func HTTPStatus(err error) int {
	switch {
	// 400: dados malformados ou campos obrigatórios ausentes.
	case errors.Is(err, ErrCultivarNameRequired),
		errors.Is(err, ErrCultivarIDRequired),
		errors.Is(err, ErrScaleOutOfRange),
		errors.Is(err, ErrInvalidSpecies),
		errors.Is(err, ErrRangeInverted),
		errors.Is(err, ErrIntegerRequired),
		errors.Is(err, ErrRangeNegative),
		errors.Is(err, ErrPercentOutOfRange),
		errors.Is(err, ErrInvalidOption),
		errors.Is(err, ErrInvalidDate),
		errors.Is(err, ErrInvalidSourceURL),
		errors.Is(err, ErrPastoCertoURLInvalid),
		errors.Is(err, ErrSourceTitleTooLong),
		errors.Is(err, ErrTooManySources),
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
		errors.Is(err, ErrInvalidLogoPlate),
		errors.Is(err, ErrInviteOriginNotAllowed),
		errors.Is(err, ErrDefaultBrsBrandMustSellBrs),
		errors.Is(err, ErrStandardNameRequired),
		errors.Is(err, ErrSourceStandardRequired),
		errors.Is(err, ErrInvalidStandardSource),
		errors.Is(err, ErrPmsNotPositive),
		errors.Is(err, ErrPmsOutOfRange),
		errors.Is(err, ErrPmsTooPrecise),
		errors.Is(err, ErrFooterOrderMismatch),
		errors.Is(err, ErrFooterEntryNameRequired),
		errors.Is(err, ErrFooterEntryLogoRequired),
		errors.Is(err, ErrFooterEntryShapeInvalid),
		errors.Is(err, ErrInvalidNegotiation),
		errors.Is(err, ErrInvalidReportQuery),
		errors.Is(err, ErrInvalidUsagePing):
		return http.StatusBadRequest

	// 401: falhas de autenticação.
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

	// 403: falhas de autorização.
	case errors.Is(err, ErrForbidden),
		errors.Is(err, ErrInvalidCurrentPassword),
		errors.Is(err, ErrPartnerInactive),
		errors.Is(err, ErrSessionsRevoked),
		errors.Is(err, ErrCannotRemoveSuperuser):
		return http.StatusForbidden

	// 404: o recurso não existe.
	case errors.Is(err, ErrCultivarNotFound),
		errors.Is(err, ErrCultivarDetailsNotFound),
		errors.Is(err, ErrPartnerNotFound),
		errors.Is(err, ErrBrandNotFound),
		errors.Is(err, ErrPartnerBrandNotFound),
		errors.Is(err, ErrUserNotFound),
		errors.Is(err, ErrImageNotFound),
		errors.Is(err, ErrNoBrsBrandConfigured),
		errors.Is(err, ErrStandardNotFound),
		errors.Is(err, ErrSourceStandardNotFound),
		errors.Is(err, ErrLegalAcceptanceNotFound),
		errors.Is(err, ErrFooterEntryNotFound),
		errors.Is(err, ErrNegotiationNotFound):
		return http.StatusNotFound

	// 409: conflitos de estado, em geral restrições de unicidade.
	case errors.Is(err, ErrBrandCodeUnavailable),
		errors.Is(err, ErrPartnerBrandExists),
		errors.Is(err, ErrNotTestCode),
		errors.Is(err, ErrBrandResold),
		errors.Is(err, ErrCultivarNameUnavailable),
		errors.Is(err, ErrCultivarExists),
		errors.Is(err, ErrCultivarDetailsExists),
		errors.Is(err, ErrSlugUnavailable),
		errors.Is(err, ErrEmailUnavailable),
		errors.Is(err, ErrImageInUse),
		errors.Is(err, ErrImageHashExists),
		errors.Is(err, ErrAlreadySuperuser),
		errors.Is(err, ErrUserNotPending),
		errors.Is(err, ErrStandardNameUnavailable),
		errors.Is(err, ErrFooterFull),
		errors.Is(err, ErrPartnerAlreadyInFooter),
		errors.Is(err, ErrPartnerInFooter),
		errors.Is(err, ErrFooterEntryIsPartner),
		errors.Is(err, ErrNegotiationIDTaken):
		return http.StatusConflict

	// 429: o rate limiter disparou.
	case errors.Is(err, ErrRateLimitExceeded),
		errors.Is(err, ErrPasswordResetRateLimitExceeded),
		errors.Is(err, ErrCurrentPasswordRateLimited):
		return http.StatusTooManyRequests

	// 502: uma dependência externa falhou (Resend, ou Pasto Certo fora do ar ou com outro formato).
	case errors.Is(err, ErrFeedbackDeliveryFailed),
		errors.Is(err, ErrPastoCertoPageUnrecognised),
		errors.Is(err, ErrPastoCertoUnreachable):
		return http.StatusBadGateway

	// 503: o serviço reader não está configurado ou não responde.
	case errors.Is(err, ErrReaderUnavailable):
		return http.StatusServiceUnavailable

	// 504: o reader respondeu, mas a página não renderizou a tempo.
	case errors.Is(err, ErrPastoCertoNotLoaded):
		return http.StatusGatewayTimeout

	// 500: erros de banco, bugs, tudo que não foi mapeado.
	default:
		return http.StatusInternalServerError
	}
}

// Code é o identificador em que o cliente se baseia; a mensagem é prosa e pode mudar.
func Code(err error) string {
	switch {
	case errors.Is(err, ErrBrandResold):
		return "brand_resold"
	case errors.Is(err, ErrPartnerBrandExists):
		return "partner_brand_exists"
	case errors.Is(err, ErrNotTestCode):
		return "not_test_code"
	case errors.Is(err, ErrBrandCodeUnavailable):
		return "brand_code_unavailable"
	case errors.Is(err, ErrInvalidCurrentPassword):
		return "invalid_current_password"
	case errors.Is(err, ErrCurrentPasswordRateLimited):
		return "current_password_rate_limited"
	case errors.Is(err, ErrSlugUnavailable):
		return "slug_unavailable"
	case errors.Is(err, ErrEmailUnavailable):
		return "email_unavailable"
	case errors.Is(err, ErrUserNotPending):
		return "user_not_pending"
	case errors.Is(err, ErrCultivarDetailsExists):
		return "cultivar_details_exists"
	case errors.Is(err, ErrRangeInverted):
		return "range_inverted"
	case errors.Is(err, ErrIntegerRequired):
		return "integer_required"
	case errors.Is(err, ErrScaleOutOfRange):
		return "scale_out_of_range"
	case errors.Is(err, ErrRangeNegative):
		return "range_negative"
	case errors.Is(err, ErrPercentOutOfRange):
		return "percent_out_of_range"
	case errors.Is(err, ErrInvalidOption):
		return "invalid_option"
	case errors.Is(err, ErrInvalidDate):
		return "invalid_date"
	case errors.Is(err, ErrInvalidSourceURL):
		return "invalid_source_url"
	case errors.Is(err, ErrPastoCertoURLInvalid):
		return "pasto_certo_url_invalid"
	case errors.Is(err, ErrReaderUnavailable):
		return "reader_unavailable"
	case errors.Is(err, ErrPastoCertoNotLoaded):
		return "pasto_certo_not_loaded"
	case errors.Is(err, ErrPastoCertoUnreachable):
		return "pasto_certo_unreachable"
	case errors.Is(err, ErrPastoCertoPageUnrecognised):
		return "pasto_certo_page_unrecognised"
	case errors.Is(err, ErrSourceTitleTooLong):
		return "source_title_too_long"
	case errors.Is(err, ErrTooManySources):
		return "too_many_sources"
	case errors.Is(err, ErrPmsOutOfRange):
		return "pms_out_of_range"
	case errors.Is(err, ErrPmsTooPrecise):
		return "pms_too_precise"
	case errors.Is(err, ErrFooterFull):
		return "footer_full"
	case errors.Is(err, ErrPartnerAlreadyInFooter):
		return "partner_already_in_footer"
	case errors.Is(err, ErrPartnerInFooter):
		return "partner_in_footer"
	case errors.Is(err, ErrFooterEntryNotFound):
		return "footer_entry_not_found"
	case errors.Is(err, ErrFooterEntryIsPartner):
		return "footer_entry_is_partner"
	case errors.Is(err, ErrFooterOrderMismatch):
		return "footer_order_mismatch"
	case errors.Is(err, ErrFooterEntryNameRequired):
		return "footer_entry_name_required"
	case errors.Is(err, ErrFooterEntryLogoRequired):
		return "footer_entry_logo_required"
	case errors.Is(err, ErrFooterEntryShapeInvalid):
		return "footer_entry_shape_invalid"
	case errors.Is(err, ErrInvalidNegotiation):
		return "invalid_negotiation"
	case errors.Is(err, ErrInvalidReportQuery):
		return "invalid_report_query"
	case errors.Is(err, ErrInvalidUsagePing):
		return "invalid_usage_ping"
	case errors.Is(err, ErrNegotiationNotFound):
		return "negotiation_not_found"
	case errors.Is(err, ErrNegotiationIDTaken):
		return "negotiation_id_conflict"
	default:
		return ""
	}
}
