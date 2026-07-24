package userauth

import (
	"errors"
	"net"
	"net/http"
	"strings"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type UserAuthHandler struct {
	s          *UserAuthService
	trustProxy bool
}

func NewUserAuthHandler(s *UserAuthService, trustProxyHeaders bool) *UserAuthHandler {
	return &UserAuthHandler{s: s, trustProxy: trustProxyHeaders}
}

func (h *UserAuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	// X-Forwarded-For is attacker-controlled unless a trusted proxy
	// overwrites it before the request reaches us — see the same guard in
	// partner_brands/auth/handler.go.
	clientIP, _, _ := net.SplitHostPort(r.RemoteAddr)
	if h.trustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			clientIP = strings.TrimSpace(strings.Split(xff, ",")[0])
		}
	}

	user, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Email, req.Password, clientIP)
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

	helpers.WriteJSON(w, http.StatusOK, ToAuthUserResponse(user))
}

func (h *UserAuthHandler) AcceptUserInvite(w http.ResponseWriter, r *http.Request) {
	var req AcceptInviteRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	if err := h.s.AcceptUserInvite(r.Context(), req.Token, req.Password); err != nil {
		status := myerrors.HTTPStatus(err)
		if status == http.StatusInternalServerError {
			helpers.WriteError(w, status, errors.New("internal server error"))
			return
		}
		helpers.WriteError(w, status, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
