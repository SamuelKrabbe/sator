package handlers

import (
	"encoding/json"
	"net/http"

	"github.com/SamuelKrabbe/calculadora-spv/back/internal/services"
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

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return
	}

	cultivar, err := h.s.CreateCultivar(r.Context(), req.Name, req.PmsGolden, req.PmsPodium)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(cultivar)
}
