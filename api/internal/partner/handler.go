package partner

import (
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type PartnerHandler struct {
	s *PartnerService
}

func NewPartnerHandler(s *PartnerService) *PartnerHandler {
	return &PartnerHandler{s: s}
}

func (h *PartnerHandler) CreatePartner(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req PartnerCreateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	partner, err := h.s.CreatePartner(r.Context(), actorID, req)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == myerrors.ErrSlugUnavailable.Error() {
			status = http.StatusConflict
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(partner))
}

func (h *PartnerHandler) UpdatePartner(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req PartnerUpdateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	partner, err := h.s.UpdatePartner(r.Context(), actorID, partnerID, req)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == myerrors.ErrPartnerNotFound.Error() {
			status = http.StatusNotFound
		} else if err.Error() == myerrors.ErrSlugUnavailable.Error() {
			status = http.StatusConflict
		}
		helpers.WriteError(w, status, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(partner))
}

func (h *PartnerHandler) ListPartners(w http.ResponseWriter, r *http.Request) {
	slug := r.URL.Query().Get("slug")
	if slug != "" {
		partner, err := h.s.GetPartnerBySlug(r.Context(), slug)
		if err != nil {
			helpers.WriteError(w, http.StatusNotFound, myerrors.ErrPartnerNotFound)
			return
		}
		helpers.WriteJSON(w, http.StatusOK, ToResponse(partner))
		return
	}

	var req PartnerListRequest
	if isActive := r.URL.Query().Get("is_active"); isActive != "" {
		val := isActive == "true"
		req.IsActive = &val
	}

	partners, err := h.s.ListPartners(r.Context(), req)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponses(partners))
}

func (h *PartnerHandler) GetPartnerByID(w http.ResponseWriter, r *http.Request) {
	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	partner, err := h.s.GetPartnerByID(r.Context(), partnerID)
	if err != nil {
		helpers.WriteError(w, http.StatusNotFound, myerrors.ErrPartnerNotFound)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(partner))
}

func (h *PartnerHandler) DeletePartner(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeletePartner(r.Context(), actorID, partnerID); err != nil {
		status := http.StatusInternalServerError
		if err.Error() == myerrors.ErrPartnerNotFound.Error() {
			status = http.StatusNotFound
		}
		helpers.WriteError(w, status, err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *PartnerHandler) CountPartners(w http.ResponseWriter, r *http.Request) {
	count, err := h.s.CountPartners(r.Context(), true)
	if err != nil {
		helpers.WriteError(w, http.StatusInternalServerError, err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, map[string]int64{"count": count})
}
