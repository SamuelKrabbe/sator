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

	cultivar, err := h.s.CreateCultivar(r.Context(), req.Name, req.PmsPodium, req.PmsGolden, actorID)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == myerrors.ErrNameRequired.Error() ||
			err.Error() == myerrors.ErrCultivarExists.Error() {
			status = http.StatusBadRequest
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, cultivar)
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
		*req.Name,
		*req.PmsPodium,
		*req.PmsGolden,
		cultivarID,
		actorID,
	)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == myerrors.ErrNameRequired.Error() ||
			err.Error() == myerrors.ErrCultivarExists.Error() {
			status = http.StatusBadRequest
		}
		helpers.WriteError(w, status, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, cultivar)
}

func (h *CultivarHandler) ListCultivars(w http.ResponseWriter, r *http.Request) {
	cultivars, err := h.s.ListCultivars(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	response := make([]CultivarResponse, len(cultivars))
	for i, c := range cultivars {
		response[i] = ToResponse(c)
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
		helpers.WriteError(w, http.StatusNotFound, myerrors.ErrCultivarNotFound)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, cultivar)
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
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *CultivarHandler) CountCultivars(w http.ResponseWriter, r *http.Request) {
	count, err := h.s.CountCultivars(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, map[string]int64{"count": count})
}
