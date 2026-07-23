package feedback

import (
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type FeedbackHandler struct {
	s *FeedbackService
}

func NewFeedbackHandler(s *FeedbackService) *FeedbackHandler {
	return &FeedbackHandler{s: s}
}

func (h *FeedbackHandler) CreateFeedback(w http.ResponseWriter, r *http.Request) {
	claims, err := auth.GetClaimsFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	subjectID, err := uuid.Parse(claims.SubjectID)
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req FeedbackRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	err = h.s.Submit(r.Context(), subjectID, claims.SubjectType, Category(req.Category), req.Message)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
