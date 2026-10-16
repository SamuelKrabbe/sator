package footer

import (
	"errors"
	"io"
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

type FooterEntryHandler struct {
	s *FooterEntryService
}

func NewFooterEntryHandler(s *FooterEntryService) *FooterEntryHandler {
	return &FooterEntryHandler{s: s}
}

func (h *FooterEntryHandler) ListFooterEntries(w http.ResponseWriter, r *http.Request) {
	entries, err := h.s.ListFooterEntries(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(entries))
}

func (h *FooterEntryHandler) CreateFooterEntry(w http.ResponseWriter, r *http.Request) {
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

	// Optional: a partner entry carries no logo of its own.
	var file io.Reader
	if f, _, err := r.FormFile("logo"); err == nil {
		defer f.Close()
		file = f
	}

	var req FooterEntryCreateRequest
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

	entry, err := h.s.CreateFooterEntry(r.Context(), actorID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(entry))
}

func (h *FooterEntryHandler) UpdateFooterEntry(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	footerEntryID, err := helpers.ParseUUID(r)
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

	var req FooterEntryUpdateRequest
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

	entry, err := h.s.UpdateFooterEntry(r.Context(), actorID, footerEntryID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(entry))
}

func (h *FooterEntryHandler) DeleteFooterEntry(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	footerEntryID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.s.DeleteFooterEntry(r.Context(), actorID, footerEntryID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func (h *FooterEntryHandler) ReorderFooterEntries(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	var req FooterEntryOrderRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	entries, err := h.s.ReorderFooterEntries(r.Context(), actorID, req.IDs)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponses(entries))
}
