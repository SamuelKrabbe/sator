package system

import (
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type SystemHandler struct {
	s *SystemService
}

func NewSystemHandler(s *SystemService) *SystemHandler {
	return &SystemHandler{s: s}
}

func (h *SystemHandler) TransferOwnership(w http.ResponseWriter, r *http.Request) {
	var req TransferOwnershipRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	fromUUID, err := uuid.Parse(req.FromID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrInvalidID)
		return
	}

	toUUID, err := uuid.Parse(req.ToID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrInvalidID)
		return
	}

	msg, err := h.s.TransferOwnership(r.Context(), fromUUID, toUUID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(msg))
}
