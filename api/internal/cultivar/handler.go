package cultivar

import (
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type CultivarHandler struct {
	s *CultivarService
}

func NewCultivarHandler(s *CultivarService) *CultivarHandler {
	return &CultivarHandler{s: s}
}

func (h *CultivarHandler) CreateCultivar(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req CultivarCreateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivar, err := h.s.CreateCultivar(
		r.Context(),
		req.Name,
		req.IsBrs,
		req.Species,
		actorID,
	)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(cultivar))
}

func (h *CultivarHandler) UpdateCultivar(w http.ResponseWriter, r *http.Request) {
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

	var req CultivarUpdateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivar, err := h.s.UpdateCultivar(
		r.Context(),
		req.Name,
		req.IsBrs,
		req.Species,
		cultivarID,
		actorID,
	)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(cultivar))
}

func (h *CultivarHandler) ListSpecies(w http.ResponseWriter, r *http.Request) {
	_ = helpers.WriteJSON(w, http.StatusOK, SpeciesList)
}

func (h *CultivarHandler) ListCultivars(w http.ResponseWriter, r *http.Request) {
	cultivars, err := h.s.ListCultivars(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	response := make([]CultivarResponse, len(cultivars))
	for i, c := range cultivars {
		response[i] = ToResponse(c)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *CultivarHandler) ListCultivarsWithDetails(w http.ResponseWriter, r *http.Request) {
	cultivars, err := h.s.ListCultivarsWithDetails(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	response := make([]CultivarWithDetailsResponse, len(cultivars))
	for i, c := range cultivars {
		response[i] = ToWithDetailsResponse(c)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *CultivarHandler) GetCultivarByID(w http.ResponseWriter, r *http.Request) {
	cultivarID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	cultivar, err := h.s.GetCultivarByID(r.Context(), cultivarID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(cultivar))
}

func (h *CultivarHandler) GetCultivarWithDetailsByID(w http.ResponseWriter, r *http.Request) {
	cultivarID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	cultivar, err := h.s.GetCultivarWithDetailsByID(r.Context(), cultivarID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToWithDetailsResponse(cultivar))
}

func (h *CultivarHandler) DeleteCultivar(w http.ResponseWriter, r *http.Request) {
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

	if err := h.s.DeleteCultivar(r.Context(), actorID, cultivarID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *CultivarHandler) CreateCultivarDetails(w http.ResponseWriter, r *http.Request) {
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

	model, err := FromDetailsRequest(&req, cultivarID, actorID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	dbCultivarDetails, err := h.s.CreateCultivarDetails(r.Context(), model)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToDetailsResponse(dbCultivarDetails))
}

func (h *CultivarHandler) UpdateCultivarDetails(w http.ResponseWriter, r *http.Request) {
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

	model, err := FromDetailsRequest(&req, cultivarID, actorID)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	dbCultivarDetails, err := h.s.UpdateCultivarDetails(r.Context(), model)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToDetailsResponse(dbCultivarDetails))
}

func (h *CultivarHandler) GetCultivarDetailsByCultivarID(w http.ResponseWriter, r *http.Request) {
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

	helpers.WriteJSON(w, http.StatusOK, ToDetailsResponse(result))
}

func (h *CultivarHandler) DeleteCultivarDetails(w http.ResponseWriter, r *http.Request) {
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
