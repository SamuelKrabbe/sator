package auth

import (
	"errors"
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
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
	token, err := h.s.Login(r.Context(), req.Email, req.Password)
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	http.SetCookie(w, h.newCookie("auth_token", token, time.Now().Add(h.s.TokenExpiration()), 0))
	utils.WriteJSON(w, http.StatusOK, map[string]string{"message": "login successful"})
}

func (h *AuthHandler) Logout(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, h.newCookie("auth_token", "", time.Unix(0, 0), -1))
	utils.WriteJSON(w, http.StatusOK, map[string]string{"message": "logged out"})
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

	utils.WriteJSON(w, http.StatusOK, map[string]any{
		"id":    claims.UserID,
		"name":  claims.Name,
		"email": claims.Email,
		"role":  claims.Role,
	})
}

func (h *AuthHandler) newCookie(name, value string, expires time.Time, maxAge int) *http.Cookie {
	sameSite := http.SameSiteNoneMode
	if !h.s.IsSecure() {
		sameSite = http.SameSiteLaxMode
	}
	return &http.Cookie{
		Name:     name,
		Value:    value,
		HttpOnly: true,
		Secure:   h.s.IsSecure(),
		SameSite: sameSite,
		Path:     "/",
		Expires:  expires,
		MaxAge:   maxAge,
	}
}
