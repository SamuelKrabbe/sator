package user

import (
	"errors"
	"net/http"
	"net/mail"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

var errInvalidEmail = errors.New("invalid email address")

type UserHandler struct {
	s *UserService
}

func NewUserHandler(s *UserService) *UserHandler {
	return &UserHandler{s: s}
}

func isValidEmail(email string) bool {
	_, err := mail.ParseAddress(email)
	return err == nil
}

func (h *UserHandler) CreateUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req CreateUserRequest
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if !isValidEmail(req.Email) {
		utils.WriteError(w, http.StatusBadRequest, errInvalidEmail)
		return
	}

	user, err := h.s.CreateUser(r.Context(), actorID, req.Email, req.Role)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "email is required" || err.Error() == "email already in use" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	utils.WriteJSON(w, http.StatusCreated, user)
}

func (h *UserHandler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	userID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req UpdateUserRequest
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if !isValidEmail(req.Email) {
		utils.WriteError(w, http.StatusBadRequest, errInvalidEmail)
		return
	}

	user, err := h.s.UpdateUser(r.Context(), userID, req.Name, req.Email, req.Password)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "email is required" || err.Error() == "email already in use" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	utils.WriteJSON(w, http.StatusOK, user)
}

func (h *UserHandler) UpdateUserRole(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	userID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req UpdateUserRoleRequest
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.UpdateUserRole(r.Context(), actorID, userID, req.Role)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "invalid role" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	utils.WriteJSON(w, http.StatusOK, user)
}

func (h *UserHandler) ListUsers(w http.ResponseWriter, r *http.Request) {
	email := r.URL.Query().Get("email")
	role := r.URL.Query().Get("role")

	if email != "" {
		user, err := h.s.GetUserByEmail(r.Context(), email)
		if err != nil {
			utils.WriteError(w, http.StatusNotFound, errors.New("user not found"))
			return
		}
		utils.WriteJSON(w, http.StatusOK, user)
		return
	}

	if role != "" {
		users, err := h.s.GetUsersByRole(r.Context(), role)
		if err != nil {
			utils.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		utils.WriteJSON(w, http.StatusOK, users)
		return
	}

	users, err := h.s.ListUsers(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	utils.WriteJSON(w, http.StatusOK, users)
}

func (h *UserHandler) DeleteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	userID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteUser(r.Context(), actorID, userID); err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *UserHandler) AcceptInvite(w http.ResponseWriter, r *http.Request) {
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
