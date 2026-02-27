package cultivardetails

import (
	"net/http"
	"strings"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

type CultivarDetailsHandler struct {
	s *CultivarDetailsService
}

func NewCultivarDetailsHandler(s *CultivarDetailsService) *CultivarDetailsHandler {
	return &CultivarDetailsHandler{s: s}
}

func (h *CultivarDetailsHandler) CreateCultivarDetails(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var dto CultivarDetailsRequest
	if err := utils.ParseJSON(r, &dto); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	params, err := dto.ToCreateParams(cultivarID.String(), actorID)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	details, err := h.s.CreateCultivarDetails(r.Context(), params)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "cultivar_id is required" || isIndicatorError(err) {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	utils.WriteJSON(w, http.StatusCreated, ToCultivarDetailsResponse(details))
}

func (h *CultivarDetailsHandler) UpdateCultivarDetails(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var dto CultivarDetailsRequest
	if err := utils.ParseJSON(r, &dto); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	params, err := dto.ToUpdateParams(cultivarID.String(), actorID)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	details, err := h.s.UpdateCultivarDetails(r.Context(), params)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "cultivar_id is required" || isIndicatorError(err) {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	utils.WriteJSON(w, http.StatusOK, ToCultivarDetailsResponse(details))
}

func (h *CultivarDetailsHandler) GetCultivarDetailsByCultivarID(w http.ResponseWriter, r *http.Request) {
	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	details, err := h.s.GetCultivarDetailsByCultivarID(r.Context(), cultivarID)
	if err != nil {
		utils.WriteError(w, http.StatusNotFound, err)
		return
	}

	utils.WriteJSON(w, http.StatusOK, ToCultivarDetailsResponse(details))
}

func (h *CultivarDetailsHandler) DeleteCultivarDetails(w http.ResponseWriter, r *http.Request) {
	actorID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteCultivarDetails(r.Context(), actorID, cultivarID); err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func isIndicatorError(err error) bool {
	if err == nil {
		return false
	}
	indicators := []string{
		"ind_soil_fertility", "ind_digestibility", "ind_palatability",
		"ind_drought_tolerance", "ind_cold_tolerance", "ind_spittlebug_tolerance",
	}
	msg := err.Error()
	for _, ind := range indicators {
		if strings.HasPrefix(msg, ind) {
			return true
		}
	}
	return false
}
