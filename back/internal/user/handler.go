package user

import (
	"errors"
	"net/http"
	"net/mail"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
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
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req CreateUserRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if !isValidEmail(req.Email) {
		helpers.WriteError(w, http.StatusBadRequest, errInvalidEmail)
		return
	}

	user, err := h.s.CreateInvitedUser(r.Context(), actorID, req.Email)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "email already in use" {
			status = http.StatusBadRequest
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToUserResponse(user))
}

func (h *UserHandler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	userID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req UpdateUserRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if req.Email != nil && !isValidEmail(*req.Email) {
		helpers.WriteError(w, http.StatusBadRequest, errInvalidEmail)
		return
	}

	user, err := h.s.UpdateUser(r.Context(), userID, req)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "email is required" || err.Error() == "email already in use" {
			status = http.StatusBadRequest
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToUserResponse(user))
}

func (h *UserHandler) ListUsers(w http.ResponseWriter, r *http.Request) {
	email := r.URL.Query().Get("email")
	if email != "" {
		user, err := h.s.GetUserByEmail(r.Context(), email)
		if err != nil {
			helpers.WriteError(w, http.StatusNotFound, errors.New("user not found"))
			return
		}
		helpers.WriteJSON(w, http.StatusOK, ToUserResponse(user))
		return
	}

	users, err := h.s.ListUsers(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	response := make([]UserResponse, len(users))
	for i, u := range users {
		response[i] = ToUserResponse(u)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *UserHandler) ListUsersIncludeDeleted(w http.ResponseWriter, r *http.Request) {
	email := r.URL.Query().Get("email")
	if email != "" {
		user, err := h.s.GetUserByEmailIncludeDeleted(r.Context(), email)
		if err != nil {
			helpers.WriteError(w, http.StatusNotFound, errors.New("user not found"))
			return
		}
		helpers.WriteJSON(w, http.StatusOK, ToUserResponse(user))
		return
	}

	users, err := h.s.ListUsersIncludeDeleted(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	response := make([]UserResponse, len(users))
	for i, u := range users {
		response[i] = ToUserResponse(u)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *UserHandler) DeleteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	userID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteUser(r.Context(), actorID, userID); err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
