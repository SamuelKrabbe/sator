package userauth

import (
	"errors"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type UserAuthHandler struct {
	s *UserAuthService
}

func NewUserAuthHandler(s *UserAuthService) *UserAuthHandler {
	return &UserAuthHandler{s: s}
}

func (h *UserAuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req RegisterUserRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	user, err := h.s.Register(r.Context(), req.Email, req.Password)
	if err != nil {
		status := myerrors.HTTPStatus(err)
		if status == http.StatusInternalServerError {
			helpers.WriteError(w, status, errors.New("internal server error"))
			return
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToAuthUserResponse(user))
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

	user, accessToken, refreshToken, err := h.s.Login(r.Context(), req.Email, req.Password)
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
