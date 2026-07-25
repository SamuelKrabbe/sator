package system

import (
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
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
	fromUUID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req TransferOwnershipRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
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

func (h *SystemHandler) AcknowledgeOwnership(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	if err := h.s.AcknowledgeOwnership(r.Context(), actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
