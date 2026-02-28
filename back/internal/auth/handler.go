package auth

import (
	"errors"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
	"github.com/jackc/pgx/v5/pgtype"
)

type AuthHandler struct {
	s *AuthService
}

func NewAuthHandler(s *AuthService) *AuthHandler {
	return &AuthHandler{s: s}
}

func (h *AuthHandler) Register(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name     string `json:"name"`
		Email    string `json:"email"`
		Password string `json:"password"`
		Role     string `json:"role"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	user, err := h.s.Register(r.Context(), req.Name, req.Email, req.Password, req.Role)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "email and password are required" || err.Error() == "email already in use" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}
	utils.WriteJSON(w, http.StatusCreated, map[string]any{
		"id":    user.ID,
		"name":  user.Name,
		"email": user.Email,
		"role":  user.Role,
	})
}

func (h *AuthHandler) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	// Login validates credentials and returns access token
	accessToken, err := h.s.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	// Get the user to generate refresh token
	user, err := h.s.q.GetUserByEmailForAuth(r.Context(), req.Email)
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	refreshToken, err := h.s.GenerateRefreshToken(r.Context(), user.ID)
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	accessExpires := time.Now().Add(h.s.TokenExpiration())
	refreshExpires := time.Now().Add(h.s.RefreshTokenExpiration())

	http.SetCookie(w, h.newCookie("auth_token", accessToken, accessExpires, int(h.s.TokenExpiration().Seconds())))
	http.SetCookie(w, h.newCookie("refresh_token", refreshToken, refreshExpires, int(h.s.RefreshTokenExpiration().Seconds())))

	utils.WriteJSON(w, http.StatusOK, map[string]string{"message": "login successful"})
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	// Revoke refresh token if present
	if cookie, err := r.Cookie("refresh_token"); err == nil {
		_ = h.s.RevokeRefreshToken(r.Context(), cookie.Value)
	}

	http.SetCookie(w, h.newCookie("auth_token", "", time.Unix(0, 0), -1))
	http.SetCookie(w, h.newCookie("refresh_token", "", time.Unix(0, 0), -1))
	utils.WriteJSON(w, http.StatusOK, map[string]string{"message": "logged out"})
}

func (h *AuthHandler) Refresh(w http.ResponseWriter, r *http.Request) {
	cookie, err := r.Cookie("refresh_token")
	if err != nil {
		http.Error(w, "missing refresh token", http.StatusUnauthorized)
		return
	}

	newAccess, newRefresh, err := h.s.RefreshAccessToken(r.Context(), cookie.Value)
	if err != nil {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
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
		utils.WriteError(w, http.StatusUnauthorized, errors.New("missing auth token"))
		return
	}
	claims, err := h.s.ValidateToken(cookie.Value)
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	var userID pgtype.UUID
	if err := userID.Scan(claims.UserID); err != nil {
		utils.WriteError(w, http.StatusBadRequest, errors.New("invalid user id"))
		return
	}
	user, err := h.s.q.GetUserByID(r.Context(), userID)
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	utils.WriteJSON(w, http.StatusOK, map[string]any{
		"id":    user.ID,
		"name":  user.Name,
		"email": user.Email,
		"role":  user.Role,
	})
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
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.AcceptInvite(r.Context(), req.Token, req.Password); err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "invalid or expired invite token" || err.Error() == "invalid token format" || err.Error() == "token and password are required" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
