package partnerbrands

import (
	"net/http"
	"time"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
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

	var req PartnerBrandCreateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	pb, err := h.s.CreatePartnerBrand(r.Context(), actorID, req)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusCreated, ToResponse(pb))
}

func (h *PartnerBrandHandler) UpdatePartnerBrand(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	id, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req PartnerBrandUpdateRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	pb, err := h.s.UpdatePartnerBrand(r.Context(), actorID, id, req)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(pb))
}

func (h *PartnerBrandHandler) DeletePartnerBrand(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	id, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	if err := h.s.DeletePartnerBrand(r.Context(), actorID, id); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *PartnerBrandHandler) UnlockTestCodeLogin(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	id, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	until, err := h.s.UnlockTestCodeLogin(r.Context(), actorID, id)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, UnlockResponse{UnlockedUntil: until.Format(time.RFC3339)})
}

// ListPartnerBrands lista todo código de todo parceiro, para a grade Códigos do admin. Só staff.
func (h *PartnerBrandHandler) ListPartnerBrands(w http.ResponseWriter, r *http.Request) {
	codes, err := h.s.ListPartnerBrands(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(codes))
}

func (h *PartnerBrandHandler) GetPartnerBrandByID(w http.ResponseWriter, r *http.Request) {
	id, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	pb, err := h.s.GetPartnerBrandByID(r.Context(), id)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(pb))
}

func (h *PartnerBrandHandler) SuggestPartnerBrandCode(w http.ResponseWriter, r *http.Request) {
	code, err := h.s.SuggestPartnerBrandCode(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, map[string]string{"code": code})
}

func (h *PartnerBrandHandler) GetLoginAnalyticsBreakdown(w http.ResponseWriter, r *http.Request) {
	id, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	breakdown, err := h.s.GetLoginAnalyticsBreakdown(r.Context(), id)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToLoginAnalyticsBreakdownResponses(breakdown))
}
