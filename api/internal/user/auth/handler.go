package userauth

import (
	"errors"
	"net/http"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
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

	clientIP := genericauth.ClientIP(r, h.trustProxy)
	user, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Email, req.Password, clientIP, r.Header.Get("Origin"))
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

	clientIP := genericauth.ClientIP(r, h.trustProxy)
	// 202 em qualquer caso: RequestPasswordReset devolve nil para email desconhecido, então
	// isto não distingue os casos. Erros de rate limit e allowlist ainda aparecem.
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
