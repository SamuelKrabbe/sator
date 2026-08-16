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

	// X-Forwarded-For is attacker-controlled unless a trusted proxy
	// overwrites it before the request reaches us, so it's only honored
	// when explicitly enabled — otherwise the per-IP login rate limit is
	// trivially reset by sending a new value on every request.
	clientIP, _, _ := net.SplitHostPort(r.RemoteAddr)
	if h.trustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			clientIP = strings.TrimSpace(strings.Split(xff, ",")[0])
		}
	}

	brand, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Code, clientIP, r.UserAgent(), req.ClientTimezone)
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
