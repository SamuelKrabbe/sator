package auth

import (
	"errors"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type AuthHandler struct {
	s *AuthService
}

func NewAuthHandler(s *AuthService) *AuthHandler {
	return &AuthHandler{s: s}
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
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

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}

	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	accessToken, err := h.s.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid credentials"))
		return
	}

	user, err := h.s.q.GetUserByEmailForAuth(r.Context(), req.Email)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, errors.New("internal server error"))
		return
	}

	refreshToken, err := h.s.GenerateRefreshToken(r.Context(), user.ID)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, errors.New("internal server error"))
		return
	}

	accessExpires := time.Now().Add(h.s.TokenExpiration())
	refreshExpires := time.Now().Add(h.s.RefreshTokenExpiration())

	http.SetCookie(w, h.newCookie("auth_token", accessToken, accessExpires, int(h.s.TokenExpiration().Seconds())))
	http.SetCookie(w, h.newCookie("refresh_token", refreshToken, refreshExpires, int(h.s.RefreshTokenExpiration().Seconds())))

	helpers.WriteJSON(w, http.StatusOK, map[string]string{"message": "login successful"})
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	// Revoke refresh token if present
	if cookie, err := r.Cookie("refresh_token"); err == nil {
		_ = h.s.RevokeRefreshToken(r.Context(), cookie.Value)
	}

	http.SetCookie(w, h.newCookie("auth_token", "", time.Unix(0, 0), -1))
	http.SetCookie(w, h.newCookie("refresh_token", "", time.Unix(0, 0), -1))
	helpers.WriteJSON(w, http.StatusOK, map[string]string{"message": "logged out"})
}

func (h *AuthHandler) Refresh(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("refresh_token")
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, errors.New("authentication required"))
		return
	}

	newAccess, newRefresh, err := h.s.RefreshAccessToken(r.Context(), cookie.Value)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid session"))
		return
	}

	accessExpires := time.Now().Add(h.s.TokenExpiration())
	refreshExpires := time.Now().Add(h.s.RefreshTokenExpiration())

	http.SetCookie(w, h.newCookie("auth_token", newAccess, accessExpires, int(h.s.TokenExpiration().Seconds())))
	http.SetCookie(w, h.newCookie("refresh_token", newRefresh, refreshExpires, int(h.s.RefreshTokenExpiration().Seconds())))
	w.WriteHeader(http.StatusNoContent)
}

func (h *AuthHandler) Me(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("auth_token")
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, errors.New("authentication required"))
		return
	}

	claims, err := h.s.ValidateToken(cookie.Value)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, errors.New("invalid session"))
		return
	}

	userID, err := uuid.Parse(claims.UserID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid request"))
		return
	}

	dbUser, err := h.s.q.GetUserByID(r.Context(), userID)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, errors.New("internal server error"))
		return
	}

	ownerID, err := h.s.q.GetOwnerID(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, errors.New("internal server error"))
		return
	}

	me := FromDBToAuthUserModel(dbUser, dbUser.ID == ownerID)
	helpers.WriteJSON(w, http.StatusOK, ToAuthUserResponse(me))
}

func (h *AuthHandler) newCookie(name, value string, expires time.Time, maxAge int) *http.Cookie {
	sameSite := http.SameSiteNoneMode
	secure := h.s.IsSecure()
	partitioned := false

	if !secure {
		sameSite = http.SameSiteLaxMode
	} else {
		partitioned = true
	}

	return &http.Cookie{
		Name:        name,
		Value:       value,
		HttpOnly:    true,
		Secure:      secure,
		SameSite:    sameSite,
		Path:        "/",
		Expires:     expires,
		MaxAge:      maxAge,
		Partitioned: partitioned,
	}
}

func (h *AuthHandler) AcceptInvite(w http.ResponseWriter, r *http.Request) {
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
