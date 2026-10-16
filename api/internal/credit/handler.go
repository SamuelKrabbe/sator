package credit

import (
	"errors"
	"io"
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type CreditHandler struct {
	s *CreditService
}

func NewCreditHandler(s *CreditService) *CreditHandler {
	return &CreditHandler{s: s}
}

func (h *CreditHandler) ListCredits(w http.ResponseWriter, r *http.Request) {
	credits, err := h.s.ListCredits(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(credits))
}

func (h *CreditHandler) CreateCredit(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	if err := helpers.ParseMultipartForm(w, r); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("file upload too large or invalid multipart form"))
		return
	}
	defer r.MultipartForm.RemoveAll()

	// Optional: a partner credit carries no logo of its own.
	var file io.Reader
	if f, _, err := r.FormFile("logo"); err == nil {
		defer f.Close()
		file = f
	}

	var req CreditCreateRequest
	if val := r.FormValue("partner_id"); val != "" {
		id, err := uuid.Parse(val)
		if err != nil {
			helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrInvalidID)
			return
		}
		req.PartnerID = &id
	}
	req.Name = r.FormValue("name")
	if val := r.FormValue("website_url"); val != "" {
		req.WebsiteURL = &val
	}
	if val := r.FormValue("logo_plate"); val != "" {
		req.LogoPlate = &val
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	credit, err := h.s.CreateCredit(r.Context(), actorID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(credit))
}

func (h *CreditHandler) UpdateCredit(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	creditID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := helpers.ParseMultipartForm(w, r); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("file upload too large or invalid multipart form"))
		return
	}
	defer r.MultipartForm.RemoveAll()

	var file io.Reader
	if f, _, err := r.FormFile("logo"); err == nil {
		defer f.Close()
		file = f
	}

	var req CreditUpdateRequest
	if val := r.FormValue("name"); val != "" {
		req.Name = &val
	}
	req.WebsiteURL = helpers.ClearableFormValue(r.PostForm, "website_url")
	if val := r.FormValue("logo_plate"); val != "" {
		req.LogoPlate = &val
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	credit, err := h.s.UpdateCredit(r.Context(), actorID, creditID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(credit))
}

func (h *CreditHandler) DeleteCredit(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	creditID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteCredit(r.Context(), actorID, creditID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *CreditHandler) ReorderCredits(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req CreditOrderRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	credits, err := h.s.ReorderCredits(r.Context(), actorID, req.IDs)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponses(credits))
}
