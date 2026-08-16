package partnerbrands

import (
	"errors"
	"io"
	"net/http"
	"strconv"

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

	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	// Restrict multi-part uploads to 10MB to maintain server health
	if err := helpers.ParseMultipartForm(w, r); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("file upload too large or invalid multipart form"))
		return
	}
	defer r.MultipartForm.RemoveAll()

	file, _, err := r.FormFile("logo")
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, errors.New("brand logo file is required"))
		return
	}
	defer file.Close()

	var req PartnerBrandCreateRequest
	req.Name = r.FormValue("name")
	req.Code = r.FormValue("code")

	if val := r.FormValue("can_sell_brs"); val != "" {
		b, err := strconv.ParseBool(val)
		if err != nil {
			helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid can_sell_brs value"))
			return
		}
		req.CanSellBrs = b
	}
	if val := r.FormValue("is_default_brs_brand"); val != "" {
		b, err := strconv.ParseBool(val)
		if err != nil {
			helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid is_default_brs_brand value"))
			return
		}
		req.IsDefaultBrsBrand = b
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.CreatePartnerBrand(r.Context(), actorID, partnerID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(brand))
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

	var req PartnerBrandUpdateRequest
	if val := r.FormValue("name"); val != "" {
		req.Name = &val
	}
	if val := r.FormValue("code"); val != "" {
		req.Code = &val
	}
	if val := r.FormValue("can_sell_brs"); val != "" {
		b, err := strconv.ParseBool(val)
		if err != nil {
			helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid can_sell_brs value"))
			return
		}
		req.CanSellBrs = &b
	}
	if val := r.FormValue("is_default_brs_brand"); val != "" {
		b, err := strconv.ParseBool(val)
		if err != nil {
			helpers.WriteError(w, http.StatusBadRequest, errors.New("invalid is_default_brs_brand value"))
			return
		}
		req.IsDefaultBrsBrand = &b
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.UpdatePartnerBrand(r.Context(), actorID, brandID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(brand))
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
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *PartnerBrandHandler) ListPartnerBrandsByPartnerID(w http.ResponseWriter, r *http.Request) {
	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	brands, err := h.s.ListPartnerBrandsByPartnerID(r.Context(), partnerID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(brands))
}

// ListAllPartnerBrands returns every brand across every partner for the
// admin Brands page's global grid (staff-only — see
// PartnerBrandService.ListAllPartnerBrands).
func (h *PartnerBrandHandler) ListAllPartnerBrands(w http.ResponseWriter, r *http.Request) {
	brands, err := h.s.ListAllPartnerBrands(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(brands))
}

func (h *PartnerBrandHandler) GetPartnerBrandByID(w http.ResponseWriter, r *http.Request) {
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	brand, err := h.s.GetPartnerBrandByID(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(brand))
}

func (h *PartnerBrandHandler) GetPartnerBrandByCode(w http.ResponseWriter, r *http.Request) {
	brandCode := r.PathValue("code")
	if brandCode == "" {
		helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrBrandCodeRequired)
		return
	}
	brand, err := h.s.GetPartnerBrandByCode(r.Context(), brandCode)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(brand))
}

// GetBrsBrand resolves which brand's logos watermark a BRS (EMBRAPA-restricted)
// cultivar report for the calling brand session: itself if licensed to sell
// BRS, otherwise the configured default brand.
func (h *PartnerBrandHandler) GetBrsBrand(w http.ResponseWriter, r *http.Request) {
	brandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	brand, err := h.s.ResolveBrsBrandForSession(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToBrsBrandResponse(brand))
}

// GetDefaultBrsBrandInfo tells staff which brand currently holds
// is_default_brs_brand, so the admin edit form can warn that flipping the
// toggle for a different brand will take the title away from this one.
func (h *PartnerBrandHandler) GetDefaultBrsBrandInfo(w http.ResponseWriter, r *http.Request) {
	brand, err := h.s.GetDefaultBrsBrandInfo(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToDefaultBrsBrandInfoResponse(brand))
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
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	breakdown, err := h.s.GetLoginAnalyticsBreakdown(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToLoginAnalyticsBreakdownResponses(breakdown))
}
