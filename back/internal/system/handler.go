package system

import (
	"fmt"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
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
		helpers.WriteError(w, http.StatusBadRequest, fmt.Errorf("invalid fromID: %w", err))
		return
	}

	toUUID, err := uuid.Parse(req.ToID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, fmt.Errorf("invalid toID: %w", err))
		return
	}

	msg, err := h.s.TransferOwnership(r.Context(), fromUUID, toUUID)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToTransferOwnershipResponse(msg))
}
