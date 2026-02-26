package cultivar

import (
	"errors"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

type CultivarHandler struct {
	s *CultivarService
}

func NewCultivarHandler(s *CultivarService) *CultivarHandler {
	return &CultivarHandler{s: s}
}

func (h *CultivarHandler) CreateCultivar(w http.ResponseWriter, r *http.Request) {
	userID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var dto CultivarDTO
	if err := utils.ParseJSON(r, &dto); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivar, err := h.s.CreateCultivar(r.Context(), dto.ToCreateParams(userID))
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "name is required" || err.Error() == "cultivar already exists" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}

	utils.WriteJSON(w, http.StatusCreated, cultivar)
}

func (h *CultivarHandler) UpdateCultivar(w http.ResponseWriter, r *http.Request) {
	userID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var dto CultivarDTO
	if err := utils.ParseJSON(r, &dto); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivar, err := h.s.UpdateCultivar(r.Context(), dto.ToUpdateParams(cultivarID, userID))
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "name is required" || err.Error() == "cultivar already exists" {
			status = http.StatusBadRequest
		}
		utils.WriteError(w, status, err)
		return
	}
	utils.WriteJSON(w, http.StatusOK, cultivar)
}

func (h *CultivarHandler) ListCultivars(w http.ResponseWriter, r *http.Request) {
	cultivars, err := h.s.ListCultivars(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	utils.WriteJSON(w, http.StatusOK, cultivars)
}

func (h *CultivarHandler) GetCultivarByID(w http.ResponseWriter, r *http.Request) {
	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	cultivar, err := h.s.GetCultivarByID(r.Context(), cultivarID)
	if err != nil {
		utils.WriteError(w, http.StatusNotFound, errors.New("cultivar not found"))
		return
	}
	utils.WriteJSON(w, http.StatusOK, cultivar)
}

func (h *CultivarHandler) DeleteCultivar(w http.ResponseWriter, r *http.Request) {
	userID, err := auth.GetUserIDFromContext(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	cultivarID, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteCultivar(r.Context(), userID, cultivarID); err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *CultivarHandler) CountCultivars(w http.ResponseWriter, r *http.Request) {
	count, err := h.s.CountCultivars(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	utils.WriteJSON(w, http.StatusOK, map[string]int64{"count": count})
}
