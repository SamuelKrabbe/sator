package handlers

import (
	"errors"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/services"
	"github.com/SamuelKrabbe/calculadora-spv/back/utils"
)

type CultivarHandler struct {
	s *services.CultivarService
}

func NewCultivarHandler(s *services.CultivarService) *CultivarHandler {
	return &CultivarHandler{s: s}
}

func (h *CultivarHandler) CreateCultivar(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Name      string `json:"name"`
		PmsGolden string `json:"pms_golden"`
		PmsPodium string `json:"pms_podium"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	cultivar, err := h.s.CreateCultivar(r.Context(), req.Name, req.PmsGolden, req.PmsPodium)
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

func (h *CultivarHandler) ListCultivars(w http.ResponseWriter, r *http.Request) {
	cultivars, err := h.s.ListCultivars(r.Context())
	if err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	utils.WriteJSON(w, http.StatusOK, cultivars)
}

func (h *CultivarHandler) GetCultivarByID(w http.ResponseWriter, r *http.Request) {
	id, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	cultivar, err := h.s.GetCultivarByID(r.Context(), id)
	if err != nil {
		utils.WriteError(w, http.StatusNotFound, errors.New("cultivar not found"))
		return
	}
	utils.WriteJSON(w, http.StatusOK, cultivar)
}

func (h *CultivarHandler) UpdateCultivar(w http.ResponseWriter, r *http.Request) {
	id, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	var req struct {
		Name      string `json:"name"`
		PmsGolden string `json:"pms_golden"`
		PmsPodium string `json:"pms_podium"`
	}
	if err := utils.ParseJSON(r, &req); err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	cultivar, err := h.s.UpdateCultivar(r.Context(), id, req.Name, req.PmsGolden, req.PmsPodium)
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

func (h *CultivarHandler) DeleteCultivar(w http.ResponseWriter, r *http.Request) {
	id, err := utils.ParseUUID(r)
	if err != nil {
		utils.WriteError(w, http.StatusBadRequest, err)
		return
	}
	if err := h.s.DeleteCultivar(r.Context(), id); err != nil {
		utils.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
