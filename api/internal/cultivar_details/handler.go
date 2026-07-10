package cultivardetails

import (
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type CultivarDetailsHandler struct {
	s *CultivarDetailsService
}

func NewCultivarDetailsHandler(s *CultivarDetailsService) *CultivarDetailsHandler {
	return &CultivarDetailsHandler{s: s}
}

func (h *CultivarDetailsHandler) CreateCultivarDetails(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req CultivarDetailsRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	model, err := req.FromRequest(cultivarID, actorID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	dbCultivarDetails, err := h.s.CreateCultivarDetails(r.Context(), model)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(dbCultivarDetails))
}

func (h *CultivarDetailsHandler) UpdateCultivarDetails(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req CultivarDetailsRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	model, err := req.FromRequest(cultivarID, actorID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	dbCultivarDetails, err := h.s.UpdateCultivarDetails(r.Context(), model)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(dbCultivarDetails))
}

func (h *CultivarDetailsHandler) GetCultivarDetailsByCultivarID(w http.ResponseWriter, r *http.Request) {
	cultivarID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	result, err := h.s.GetCultivarDetailsByCultivarID(r.Context(), cultivarID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(result))
}

func (h *CultivarDetailsHandler) DeleteCultivarDetails(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteCultivarDetails(r.Context(), actorID, cultivarID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}
