package userauth

import (
	"errors"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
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
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.Register(r.Context(), req.Email, req.Password)
	if err != nil {
		status := http.StatusInternalServerError

		switch err.Error() {
		case "email and password are required":
			status = http.StatusBadRequest
			helpers.WriteError(w, status, errors.New("missing required fields"))
			return

		case "email already in use":
			status = http.StatusBadRequest
			helpers.WriteError(w, status, errors.New("unable to create account"))
			return
		}

		helpers.WriteError(w, status, errors.New("internal server error"))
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

	accessToken, refreshToken, err := h.s.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid credentials"))
		return
	}

	accessExpires := time.Now().Add(h.s.a.TokenExpiration())
	refreshExpires := time.Now().Add(h.s.a.RefreshTokenExpiration())

	http.SetCookie(w, h.s.a.NewCookie(
		"auth_token",
		accessToken,
		accessExpires,
		int(h.s.a.TokenExpiration().Seconds()),
	))
	http.SetCookie(w, h.s.a.NewCookie(
		"refresh_token",
		refreshToken,
		refreshExpires,
		int(h.s.a.RefreshTokenExpiration().Seconds()),
	))

	helpers.WriteJSON(w, http.StatusOK, map[string]string{"message": "login successful"})
}

func (h *UserAuthHandler) AcceptInvite(w http.ResponseWriter, r *http.Request) {
	var req AcceptInviteRequest

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	if err := h.s.AcceptInvite(r.Context(), req.Token, req.Password); err != nil {
		status := http.StatusInternalServerError

		if errors.Is(err, myerrors.ErrInvalidToken) ||
			errors.Is(err, myerrors.ErrInvalidTokenFmt) ||
			errors.Is(err, myerrors.ErrMissingFields) {
			status = http.StatusBadRequest
			helpers.WriteError(w, status, errors.New("invalid invite token"))
			return
		}

		helpers.WriteError(w, status, errors.New("internal server error"))
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
