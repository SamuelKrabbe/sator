package partnerauth

import (
	"errors"
	"net/http"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type PartnerAuthHandler struct {
	s          *PartnerAuthService
	trustProxy bool
}

func NewPartnerAuthHandler(s *PartnerAuthService, trustProxyHeaders bool) *PartnerAuthHandler {
	return &PartnerAuthHandler{s: s, trustProxy: trustProxyHeaders}
}

func (h *PartnerAuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	clientIP := genericauth.ClientIP(r, h.trustProxy)
	brand, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Code, clientIP, r.UserAgent(), req.ClientTimezone, r.Header.Get("Origin"))
	if err != nil {
		status := myerrors.HTTPStatus(err)
		if status == http.StatusInternalServerError {
			helpers.WriteError(w, status, errors.New("internal server error"))
			return
		}
		helpers.WriteError(w, status, err)
		return
	}

	accessExpires := time.Now().Add(h.s.a.AccessTokenExpiration())
	refreshExpires := time.Now().Add(h.s.a.RefreshTokenExpiration())

	http.SetCookie(w, h.s.a.NewCookie(
		AuthCookieName,
		accessToken,
		accessExpires,
		int(h.s.a.AccessTokenExpiration().Seconds()),
	))
	http.SetCookie(w, h.s.a.NewCookie(
		RefreshCookieName,
		refreshToken,
		refreshExpires,
		int(h.s.a.RefreshTokenExpiration().Seconds()),
	))

	helpers.WriteJSON(w, http.StatusOK, ToAuthBrandResponse(brand))
}
