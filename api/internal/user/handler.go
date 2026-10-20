package user

import (
	"errors"
	"io"
	"net/http"
	"net/mail"
	"strings"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type UserHandler struct {
	s *UserService
}

func NewUserHandler(s *UserService) *UserHandler {
	return &UserHandler{s: s}
}

// ParseAddress also accepts "Name <a@b.c>" and padded input; storing the raw string
// would put that verbatim in a column the login lookup compares exactly.
func normalizeEmail(raw string) (string, error) {
	addr, err := mail.ParseAddress(strings.TrimSpace(raw))
	if err != nil {
		return "", myerrors.ErrInvalidEmail
	}
	return addr.Address, nil
}

func (h *UserHandler) CreateUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req UserCreateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	email, err := normalizeEmail(req.Email)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	user, emailSent, err := h.s.CreateInvitedUser(r.Context(), actorID, email, req.AppURL, req.Lang)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToInviteResponse(user, emailSent))
}

func (h *UserHandler) ResendInvite(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	userID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req UserInviteResendRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, emailSent, err := h.s.ResendInvite(r.Context(), actorID, userID, req.AppURL, req.Lang)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToInviteResponse(user, emailSent))
}

func (h *UserHandler) UpdateUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	userID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	// Cap form parsing at 10MB to protect server memory
	if err := helpers.ParseMultipartForm(w, r); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("file upload too large or invalid multipart form"))
		return
	}
	defer r.MultipartForm.RemoveAll()

	// Extract optional avatar modification file stream
	var file io.Reader
	if f, _, err := r.FormFile("avatar"); err == nil {
		defer f.Close()
		file = f
	}

	var req UserUpdateRequest
	if val := r.FormValue("name"); val != "" {
		req.Name = &val
	}
	if val := r.FormValue("email"); val != "" {
		email, err := normalizeEmail(val)
		if err != nil {
			helpers.WriteError(w, myerrors.HTTPStatus(err), err)
			return
		}
		req.Email = &email
	}
	if val := r.FormValue("password"); val != "" {
		req.Password = &val
	}
	if val := r.FormValue("current_password"); val != "" {
		req.CurrentPassword = &val
	}
	if val := r.FormValue("remove_avatar"); val != "" {
		req.RemoveAvatar = val == "true"
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.UpdateUser(r.Context(), actorID, userID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(user))
}

func (h *UserHandler) ListUsers(w http.ResponseWriter, r *http.Request) {
	email := r.URL.Query().Get("email")
	if email != "" {
		user, err := h.s.GetUserByEmail(r.Context(), email)
		if err != nil {
			helpers.WriteError(w, myerrors.HTTPStatus(err), err)
			return
		}
		helpers.WriteJSON(w, http.StatusOK, ToResponse(user))
		return
	}

	users, err := h.s.ListUsers(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	response := make([]UserResponse, len(users))
	for i, u := range users {
		response[i] = ToResponse(u)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *UserHandler) DeleteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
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
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *UserHandler) PromoteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	targetID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.PromoteUser(r.Context(), actorID, targetID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(user))
}

func (h *UserHandler) DemoteUser(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	targetID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	user, err := h.s.DemoteUser(r.Context(), actorID, targetID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(user))
}
