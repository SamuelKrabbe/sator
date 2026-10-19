package negotiation

import (
	"fmt"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type Handler struct {
	s          *Service
	trustProxy bool
}

func NewHandler(s *Service, trustProxy bool) *Handler {
	return &Handler{s: s, trustProxy: trustProxy}
}

func (h *Handler) Create(w http.ResponseWriter, r *http.Request) {
	partnerBrandID, err := auth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req CreateNegotiationRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, fmt.Errorf("%w: %v", myerrors.ErrInvalidNegotiation, err))
		return
	}

	created, err := h.s.Create(r.Context(), partnerBrandID, auth.ClientIP(r, h.trustProxy), req)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	helpers.WriteJSON(w, status, CreateNegotiationResponse{ID: req.ID})
}
