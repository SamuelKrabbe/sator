package usage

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

func fail(w http.ResponseWriter, err error) {
	helpers.WriteError(w, myerrors.HTTPStatus(err), err)
}

func (h *Handler) Ping(w http.ResponseWriter, r *http.Request) {
	partnerBrandID, err := auth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req PingRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		fail(w, fmt.Errorf("%w: %v", myerrors.ErrInvalidUsagePing, err))
		return
	}

	if err := h.s.Ping(r.Context(), partnerBrandID, req.DeviceID, auth.ClientIP(r, h.trustProxy), r.UserAgent()); err != nil {
		fail(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *Handler) Summary(w http.ResponseWriter, r *http.Request) {
	q, err := parseQuery(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	resp, err := h.s.Summary(r.Context(), q)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) Breakdown(w http.ResponseWriter, r *http.Request) {
	q, err := parseBreakdownQuery(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	resp, err := h.s.Breakdown(r.Context(), q)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}

func (h *Handler) Inactive(w http.ResponseWriter, r *http.Request) {
	q, err := parseQuery(r.URL.Query())
	if err != nil {
		fail(w, err)
		return
	}
	resp, err := h.s.Inactive(r.Context(), q)
	if err != nil {
		fail(w, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, resp)
}
