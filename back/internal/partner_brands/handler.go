package partnerbrands

import (
	"errors"
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
)

type PartnerBrandHandler struct {
	s *PartnerBrandService
}

func NewPartnerBrandHandler(s *PartnerBrandService) *PartnerBrandHandler {
	return &PartnerBrandHandler{s: s}
}

func (h *PartnerBrandHandler) CreatePartnerBrand(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid partner_id format"))
		return
	}

	var req CreatePartnerBrandRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.CreatePartnerBrand(r.Context(), actorID, partnerID, req)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "brand code already in use" {
			status = http.StatusConflict
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToPartnerBrandResponse(brand))
}

func (h *PartnerBrandHandler) UpdatePartnerBrand(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req UpdatePartnerBrandRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.UpdatePartnerBrand(r.Context(), actorID, brandID, req)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "brand code already in use" {
			status = http.StatusConflict
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToPartnerBrandResponse(brand))
}

func (h *PartnerBrandHandler) DeletePartnerBrand(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeletePartnerBrand(r.Context(), actorID, brandID); err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "partner brand not found" {
			status = http.StatusNotFound
		}
		helpers.WriteError(w, status, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *PartnerBrandHandler) ListPartnerBrandsByPartnerID(w http.ResponseWriter, r *http.Request) {
	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid partner_id format"))
		return
	}

	brands, err := h.s.ListPartnerBrandsByPartnerID(r.Context(), partnerID)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToPartnerBrandResponseList(brands))
}

func (h *PartnerBrandHandler) GetPartnerBrandByID(w http.ResponseWriter, r *http.Request) {
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.GetPartnerBrandByID(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, errors.New("partner brand not found"))
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToPartnerBrandResponse(brand))
}

func (h *PartnerBrandHandler) GetPartnerBrandByCode(w http.ResponseWriter, r *http.Request) {
	brandCode := r.PathValue("code")
	if brandCode == "" {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("code path parameter is required"))
		return
	}

	brand, err := h.s.GetPartnerBrandByCode(r.Context(), brandCode)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, errors.New("partner brand not found"))
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToPartnerBrandResponse(brand))
}

func (h *PartnerBrandHandler) CountPartnerBrandsByPartnerID(w http.ResponseWriter, r *http.Request) {
	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid partner_id format"))
		return
	}

	count, err := h.s.CountPartnerBrandsByPartnerID(r.Context(), partnerID)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, map[string]int64{"count": count})
}

func (h *PartnerBrandHandler) SuggestPartnerBrandCode(w http.ResponseWriter, r *http.Request) {
	code, err := h.s.SuggestPartnerBrandCode(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, map[string]string{"code": code})
}
