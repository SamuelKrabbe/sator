package legal

import (
	"net/http"
	"time"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type LegalHandler struct {
	s *LegalService
}

func NewLegalHandler(s *LegalService) *LegalHandler {
	return &LegalHandler{s: s}
}

func (h *LegalHandler) RecordAcceptance(w http.ResponseWriter, r *http.Request) {
	subjectID, subjectType, err := subjectFrom(r)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req AcceptanceRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.Accept(r.Context(), subjectID, subjectType, req.DocumentVersion, req.DocumentHash); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *LegalHandler) GetAcceptance(w http.ResponseWriter, r *http.Request) {
	subjectID, subjectType, err := subjectFrom(r)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	version := r.PathValue("version")
	row, err := h.s.Get(r.Context(), subjectID, subjectType, version)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, AcceptanceResponse{
		DocumentVersion: row.DocumentVersion,
		DocumentHash:    row.DocumentHash,
		AcceptedAt:      row.AcceptedAt.Format(time.RFC3339),
	})
}

func subjectFrom(r *http.Request) (uuid.UUID, string, error) {
	claims, err := auth.GetClaimsFromContext(r.Context())
	if err != nil {
		return uuid.UUID{}, "", err
	}
	subjectID, err := uuid.Parse(claims.SubjectID)
	if err != nil {
		return uuid.UUID{}, "", err
	}
	return subjectID, claims.SubjectType, nil
}
