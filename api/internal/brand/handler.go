package brand

import (
	"errors"
	"io"
	"net/http"
	"strconv"

	"github.com/google/uuid"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
)

type BrandHandler struct {
	s *BrandService
}

func NewBrandHandler(s *BrandService) *BrandHandler {
	return &BrandHandler{s: s}
}

func (h *BrandHandler) CreateBrand(w http.ResponseWriter, r *http.Request) {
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

	var req BrandCreateRequest
	req.Name = r.FormValue("name")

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
	if val := r.FormValue("logo_plate"); val != "" {
		req.LogoPlate = &val
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.CreateBrand(r.Context(), actorID, partnerID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToResponse(brand))
}

func (h *BrandHandler) UpdateBrand(w http.ResponseWriter, r *http.Request) {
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

	var req BrandUpdateRequest
	if val := r.FormValue("partner_id"); val != "" {
		id, err := uuid.Parse(val)
		if err != nil {
			helpers.WriteError(w, http.StatusBadRequest, myerrors.ErrInvalidID)
			return
		}
		req.PartnerID = &id
	}
	if val := r.FormValue("name"); val != "" {
		req.Name = &val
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
	if val := r.FormValue("logo_plate"); val != "" {
		req.LogoPlate = &val
	}

	if err := helpers.ValidateStruct(&req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	brand, err := h.s.UpdateBrand(r.Context(), actorID, brandID, req, file)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToResponse(brand))
}

func (h *BrandHandler) DeleteBrand(w http.ResponseWriter, r *http.Request) {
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
	if err := h.s.DeleteBrand(r.Context(), actorID, brandID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *BrandHandler) ListBrandsByPartnerID(w http.ResponseWriter, r *http.Request) {
	partnerID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	brands, err := h.s.ListBrandsByPartnerID(r.Context(), partnerID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(brands))
}

// ListBrands lista todas as marcas de todos os parceiros, para a grade Marcas do admin. Só staff.
func (h *BrandHandler) ListBrands(w http.ResponseWriter, r *http.Request) {
	brands, err := h.s.ListBrands(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponses(brands))
}

func (h *BrandHandler) GetBrandByID(w http.ResponseWriter, r *http.Request) {
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}
	brand, err := h.s.GetBrandByID(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToResponse(brand))
}

// GetBrsBrand diz de quem são os logos na marca d'água de um relatório BRS desta sessão:
// a própria marca quando licenciada para vender BRS, senão a padrão configurada.
func (h *BrandHandler) GetBrsBrand(w http.ResponseWriter, r *http.Request) {
	partnerBrandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}
	brand, err := h.s.ResolveBrsBrandForSession(r.Context(), partnerBrandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToBrsBrandResponse(brand))
}

// GetDefaultBrsBrandInfo permite ao formulário do admin avisar que ligar a opção tira a detentora atual.
func (h *BrandHandler) GetDefaultBrsBrandInfo(w http.ResponseWriter, r *http.Request) {
	brand, err := h.s.GetDefaultBrsBrandInfo(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	helpers.WriteJSON(w, http.StatusOK, ToDefaultBrsBrandInfoResponse(brand))
}
