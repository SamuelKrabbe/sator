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

func (h *UserAuthHandler) ForgotPassword(w http.ResponseWriter, r *http.Request) {
	var req ForgotPasswordRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	clientIP, _, _ := net.SplitHostPort(r.RemoteAddr)
	if h.trustProxy {
		if xff := r.Header.Get("X-Forwarded-For"); xff != "" {
			clientIP = strings.TrimSpace(strings.Split(xff, ",")[0])
		}
	}

	// Always responds 202 regardless of whether the email matched an
	// account — RequestPasswordReset itself returns nil for an unknown
	// email specifically so this handler can't tell the two cases apart.
	// Rate-limit and appURL-allowlist failures are real caller-facing
	// errors, not enumeration risks, so those still surface normally.
	if err := h.s.RequestPasswordReset(r.Context(), req.Email, req.AppURL, req.Lang, clientIP); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusAccepted)
}

func (h *UserAuthHandler) ResetPassword(w http.ResponseWriter, r *http.Request) {
	var req ResetPasswordRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	if err := h.s.ResetPassword(r.Context(), req.Token, req.Password); err != nil {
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
