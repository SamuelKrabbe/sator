package myerrors

import (
	"errors"
	"fmt"
	"net/http"
	"testing"
)

func TestHTTPStatus(t *testing.T) {
	tests := []struct {
		err  error
		want int
	}{
		{ErrCultivarNameRequired, http.StatusBadRequest},
		{ErrCultivarIDRequired, http.StatusBadRequest},
		{ErrScaleOutOfRange, http.StatusBadRequest},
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

		{ErrUnauthenticated, http.StatusUnauthorized},
		{ErrInvalidToken, http.StatusUnauthorized},
		{ErrInvalidInviteToken, http.StatusUnauthorized},
		{ErrInvalidResetToken, http.StatusUnauthorized},
		{ErrInvalidRefreshToken, http.StatusUnauthorized},
		{ErrInvalidTokenClaims, http.StatusUnauthorized},
		{ErrUnexpectedSignMethod, http.StatusUnauthorized},
		{ErrInvalidCredentials, http.StatusUnauthorized},
		{ErrSubjectTypeMismatch, http.StatusUnauthorized},

		{ErrForbidden, http.StatusForbidden},
		{ErrInvalidCurrentPassword, http.StatusForbidden},
		{ErrCannotRemoveSuperuser, http.StatusForbidden},

		{ErrCultivarNotFound, http.StatusNotFound},
		{ErrCultivarDetailsNotFound, http.StatusNotFound},
		{ErrPartnerNotFound, http.StatusNotFound},
		{ErrBrandNotFound, http.StatusNotFound},
		{ErrUserNotFound, http.StatusNotFound},
		{ErrImageNotFound, http.StatusNotFound},
		{ErrNoBrsBrandConfigured, http.StatusNotFound},

		{ErrBrandCodeUnavailable, http.StatusConflict},
		{ErrNotTestCode, http.StatusConflict},
		{ErrCultivarNameUnavailable, http.StatusConflict},
		{ErrCultivarExists, http.StatusConflict},
		{ErrSlugUnavailable, http.StatusConflict},
		{ErrEmailUnavailable, http.StatusConflict},
		{ErrCultivarDetailsExists, http.StatusConflict},
		{ErrRangeInverted, http.StatusBadRequest},
		{ErrIntegerRequired, http.StatusBadRequest},
		{ErrScaleOutOfRange, http.StatusBadRequest},
		{ErrRangeNegative, http.StatusBadRequest},
		{ErrPercentOutOfRange, http.StatusBadRequest},
		{ErrInvalidOption, http.StatusBadRequest},
		{ErrInvalidDate, http.StatusBadRequest},
		{ErrInvalidSourceURL, http.StatusBadRequest},
		{ErrSourceTitleTooLong, http.StatusBadRequest},
		{ErrTooManySources, http.StatusBadRequest},
		{ErrPmsNotPositive, http.StatusBadRequest},
		{ErrPmsOutOfRange, http.StatusBadRequest},
		{ErrPmsTooPrecise, http.StatusBadRequest},
		{ErrFooterFull, http.StatusConflict},
		{ErrPartnerAlreadyInFooter, http.StatusConflict},
		{ErrPartnerInFooter, http.StatusConflict},
		{ErrFooterEntryIsPartner, http.StatusConflict},
		{ErrFooterEntryNotFound, http.StatusNotFound},
		{ErrFooterOrderMismatch, http.StatusBadRequest},
		{ErrFooterEntryNameRequired, http.StatusBadRequest},
		{ErrFooterEntryLogoRequired, http.StatusBadRequest},
		{ErrFooterEntryShapeInvalid, http.StatusBadRequest},
		{ErrInvalidNegotiation, http.StatusBadRequest},
		{ErrInvalidReportQuery, http.StatusBadRequest},
		{ErrInvalidUsagePing, http.StatusBadRequest},
		{ErrNegotiationNotFound, http.StatusNotFound},
		{ErrNegotiationIDTaken, http.StatusConflict},
		{ErrImageInUse, http.StatusConflict},
		{ErrImageHashExists, http.StatusConflict},
		{ErrAlreadySuperuser, http.StatusConflict},
		{ErrUserNotPending, http.StatusConflict},

		{ErrRateLimitExceeded, http.StatusTooManyRequests},
		{ErrPasswordResetRateLimitExceeded, http.StatusTooManyRequests},
		{ErrCurrentPasswordRateLimited, http.StatusTooManyRequests},

		// 502: an upstream dependency failed, not a bug in this service
		{ErrFeedbackDeliveryFailed, http.StatusBadGateway},
		{ErrPastoCertoURLInvalid, http.StatusBadRequest},
		{fmt.Errorf("%w: %q", ErrPastoCertoPageUnrecognised, "Cultivar"), http.StatusBadGateway},
		{ErrReaderUnavailable, http.StatusServiceUnavailable},
		{ErrPastoCertoNotLoaded, http.StatusGatewayTimeout},
		{ErrPastoCertoUnreachable, http.StatusBadGateway},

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

func TestCode_StableIdentifiers(t *testing.T) {
	cases := []struct {
		err  error
		want string
	}{
		{ErrBrandResold, "brand_resold"},
		{ErrPartnerBrandExists, "partner_brand_exists"},
		{ErrNotTestCode, "not_test_code"},
		{ErrBrandCodeUnavailable, "brand_code_unavailable"},
		{ErrInvalidCurrentPassword, "invalid_current_password"},
		{ErrSlugUnavailable, "slug_unavailable"},
		{ErrEmailUnavailable, "email_unavailable"},
		{ErrUserNotPending, "user_not_pending"},
		{ErrCultivarDetailsExists, "cultivar_details_exists"},
		{ErrRangeInverted, "range_inverted"},
		{ErrIntegerRequired, "integer_required"},
		{ErrScaleOutOfRange, "scale_out_of_range"},
		{ErrRangeNegative, "range_negative"},
		{ErrPercentOutOfRange, "percent_out_of_range"},
		{ErrInvalidOption, "invalid_option"},
		{ErrInvalidDate, "invalid_date"},
		{ErrInvalidSourceURL, "invalid_source_url"},
		{ErrPastoCertoURLInvalid, "pasto_certo_url_invalid"},
		{ErrReaderUnavailable, "reader_unavailable"},
		{ErrPastoCertoNotLoaded, "pasto_certo_not_loaded"},
		{ErrPastoCertoUnreachable, "pasto_certo_unreachable"},
		{ErrPastoCertoPageUnrecognised, "pasto_certo_page_unrecognised"},
		{ErrSourceTitleTooLong, "source_title_too_long"},
		{ErrTooManySources, "too_many_sources"},
		{ErrCurrentPasswordRateLimited, "current_password_rate_limited"},
		{ErrPmsOutOfRange, "pms_out_of_range"},
		{ErrPmsTooPrecise, "pms_too_precise"},
		{ErrFooterFull, "footer_full"},
		{ErrPartnerAlreadyInFooter, "partner_already_in_footer"},
		{ErrPartnerInFooter, "partner_in_footer"},
		{ErrFooterEntryNotFound, "footer_entry_not_found"},
		{ErrFooterEntryIsPartner, "footer_entry_is_partner"},
		{ErrFooterOrderMismatch, "footer_order_mismatch"},
		{ErrFooterEntryNameRequired, "footer_entry_name_required"},
		{ErrFooterEntryLogoRequired, "footer_entry_logo_required"},
		{ErrFooterEntryShapeInvalid, "footer_entry_shape_invalid"},
		{ErrInvalidNegotiation, "invalid_negotiation"},
		{ErrInvalidReportQuery, "invalid_report_query"},
		{ErrInvalidUsagePing, "invalid_usage_ping"},
		{ErrNegotiationNotFound, "negotiation_not_found"},
		{ErrNegotiationIDTaken, "negotiation_id_conflict"},
		{fmt.Errorf("wrapped: %w", ErrBrandResold), "brand_resold"},
		{ErrBrandNotFound, ""},
		{errors.New("anything else"), ""},
	}
	for _, c := range cases {
		if got := Code(c.err); got != c.want {
			t.Errorf("Code(%v) = %q, want %q", c.err, got, c.want)
		}
	}
}

func TestHTTPStatus_ResellerErrors(t *testing.T) {
	if got := HTTPStatus(ErrBrandResold); got != http.StatusConflict {
		t.Errorf("ErrBrandResold: got %d, want 409", got)
	}
	if got := HTTPStatus(ErrPartnerBrandExists); got != http.StatusConflict {
		t.Errorf("ErrPartnerBrandExists: got %d, want 409", got)
	}
	if got := HTTPStatus(ErrPartnerBrandNotFound); got != http.StatusNotFound {
		t.Errorf("ErrPartnerBrandNotFound: got %d, want 404", got)
	}
}
