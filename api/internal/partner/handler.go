package partner

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"strconv"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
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

	// Cap form parsing at 10MB to protect server memory
	if err := helpers.ParseMultipartForm(w, r); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("file upload too large or invalid multipart form"))
		return
	}
	defer r.MultipartForm.RemoveAll()

	file, _, err := r.FormFile("logo")
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrPartnerLogoRequired)
		return
	}
	defer file.Close()

	var req PartnerCreateRequest
	req.Name = r.FormValue("name")
	req.Slug = r.FormValue("slug")
	if val := r.FormValue("website_url"); val != "" {
		req.WebsiteURL = &val
	}
	if val := r.FormValue("description"); val != "" {
		req.Description = &val
	}
	if val := r.FormValue("logo_plate"); val != "" {
		req.LogoPlate = &val
	}
	if val := r.FormValue("metadata"); val != "" {
		req.Metadata = json.RawMessage(val)
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	partner, err := h.s.CreatePartner(r.Context(), actorID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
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

	// Cap form parsing at 10MB
	if err := helpers.ParseMultipartForm(w, r); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("file upload too large or invalid multipart form"))
		return
	}
	defer r.MultipartForm.RemoveAll()

	// Optional on update
	var file io.Reader
	if f, _, err := r.FormFile("logo"); err == nil {
		defer f.Close()
		file = f
	}

	var req PartnerUpdateRequest
	if val := r.FormValue("name"); val != "" {
		req.Name = &val
	}
	if val := r.FormValue("slug"); val != "" {
		req.Slug = &val
	}
	req.WebsiteURL = clearableFormValue(r.PostForm, "website_url")
	req.Description = clearableFormValue(r.PostForm, "description")
	if val := r.FormValue("is_active"); val != "" {
		if parsed, err := strconv.ParseBool(val); err == nil {
			req.IsActive = &parsed
		}
	}
	if val := r.FormValue("logo_plate"); val != "" {
		req.LogoPlate = &val
	}
	if val := r.FormValue("metadata"); val != "" {
		req.Metadata = json.RawMessage(val)
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	partner, err := h.s.UpdatePartner(r.Context(), actorID, partnerID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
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
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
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

	if claims, err := genericauth.GetClaimsFromContext(r.Context()); err == nil && claims.SubjectType == genericauth.PartnerBrandSubjectType {
		subjectID, err := uuid.Parse(claims.SubjectID)
		if err != nil {
			helpers.WriteError(w, http.StatusUnauthorized, myerrors.ErrInvalidTokenClaims)
			return
		}
		visible, err := h.s.IsVisibleToBrandSession(r.Context(), subjectID, partnerID)
		if err != nil {
			helpers.WriteError(w, http.StatusInternalServerError, err)
			return
		}
		// 404, not 403: a store must not learn which ids are other stores.
		if !visible {
			helpers.WriteError(w, http.StatusNotFound, myerrors.ErrPartnerNotFound)
			return
		}
	}

	partner, err := h.s.GetPartnerByID(r.Context(), partnerID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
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
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

// Sent empty clears the column (UpdatePartner NULLIFs an empty string); absent leaves it alone.
func clearableFormValue(form url.Values, key string) *string {
	if _, ok := form[key]; !ok {
		return nil
	}
	val := form.Get(key)
	return &val
}
