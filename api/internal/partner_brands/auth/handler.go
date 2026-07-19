package partnerauth

import (
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type PartnerAuthHandler struct {
	s *PartnerAuthService
}

func NewPartnerAuthHandler(s *PartnerAuthService) *PartnerAuthHandler {
	return &PartnerAuthHandler{s: s}
}

func (h *PartnerAuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	clientIP := r.Header.Get("X-Forwarded-For")
	if clientIP == "" {
		clientIP, _, _ = net.SplitHostPort(r.RemoteAddr)
	} else {
		clientIP = strings.TrimSpace(strings.Split(clientIP, ",")[0])
	}

	brand, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Code, clientIP)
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
		"auth_token",
		accessToken,
		accessExpires,
		int(h.s.a.AccessTokenExpiration().Seconds()),
	))
	http.SetCookie(w, h.s.a.NewCookie(
		"refresh_token",
		refreshToken,
		refreshExpires,
		int(h.s.a.RefreshTokenExpiration().Seconds()),
	))

	helpers.WriteJSON(w, http.StatusOK, ToAuthBrandResponse(brand))
}
