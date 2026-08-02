package standard

import (
	"context"
	"net/http"

	genericauth "github.com/SamuelKrabbe/calculadora-spv/back/internal/auth"
	"github.com/SamuelKrabbe/calculadora-spv/back/internal/helpers"
	myerrors "github.com/SamuelKrabbe/calculadora-spv/back/internal/my_errors"
	"github.com/google/uuid"
)

// BrsBrandResolver reports which brand's data applies to a BRS cultivar for
// the calling session — its own brand when licensed, otherwise the
// configured default. Declared here as a one-method interface so this
// package does not depend on partner_brands.
type BrsBrandResolver interface {
	ResolveBrsBrandIDForSession(ctx context.Context, brandID uuid.UUID) (uuid.UUID, error)
}

type StandardHandler struct {
	service *StandardService
	brs     BrsBrandResolver
}

func NewStandardHandler(service *StandardService, brs BrsBrandResolver) *StandardHandler {
	return &StandardHandler{service: service, brs: brs}
}

// defaultSourceMode maps an omitted/empty "source" request field to
// SourceEmpty. A JSON body that leaves out "source" (the plain-create case)
// decodes CreateStandardRequest.Source to "", which is not the same string
// as SourceEmpty ("empty") — left uncorrected, validateCreateSource's
// switch has no "" case and falls through to its default, rejecting every
// plain create with ErrInvalidStandardSource.
func defaultSourceMode(raw string) SourceMode {
	if raw == "" {
		return SourceEmpty
	}
	return SourceMode(raw)
}

// cultivarIDFromPath mirrors helpers.ParseUUID, which only ever reads the
// "id" path value; standard/pms routes additionally carry a "cultivarId"
// segment that needs the same required/valid-UUID handling.
func cultivarIDFromPath(r *http.Request) (uuid.UUID, error) {
	idStr := r.PathValue("cultivarId")
	if idStr == "" {
		return uuid.UUID{}, myerrors.ErrIDRequired
	}
	parsed, err := uuid.Parse(idStr)
	if err != nil {
		return uuid.UUID{}, myerrors.ErrInvalidID
	}
	return parsed, nil
}

func (h *StandardHandler) ListForBrand(w http.ResponseWriter, r *http.Request) {
	brandID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	standards, err := h.service.ListStandardsForBrand(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	response := make([]StandardResponse, len(standards))
	for i, st := range standards {
		response[i] = ToStandardResponse(st)
	}
	helpers.WriteJSON(w, http.StatusOK, response)
}

func (h *StandardHandler) Create(w http.ResponseWriter, r *http.Request) {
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

	var req CreateStandardRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	created, err := h.service.CreateStandard(
		r.Context(),
		brandID,
		req.Name,
		defaultSourceMode(req.Source),
		req.FromStandardID,
		actorID,
	)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	// Reflect real sharing state: source=share points the new standard's
	// PmsSetID at an existing, already-shared set from the instant of
	// creation, so the response must not assume an empty SharedWith.
	shared, err := h.service.ListSharingBrandsForStandard(r.Context(), created.PmsSetID, created.ID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusCreated, ToStandardResponse(StandardWithSharingModel{StandardModel: created, SharedWith: shared}))
}

func (h *StandardHandler) Update(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req UpdateStandardRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	detach := req.Detach != nil && *req.Detach

	updated, err := h.service.UpdateStandard(r.Context(), standardID, req.Name, detach, actorID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	// Reflect real sharing state: a rename and/or a no-op detach (already
	// unshared, or still the sole standard on its set) leaves any existing
	// sharing relationship untouched, so the response must not assume an
	// empty SharedWith.
	shared, err := h.service.ListSharingBrandsForStandard(r.Context(), updated.PmsSetID, updated.ID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardResponse(StandardWithSharingModel{StandardModel: updated, SharedWith: shared}))
}

func (h *StandardHandler) Delete(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.service.DeleteStandard(r.Context(), standardID, actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *StandardHandler) ListPms(w http.ResponseWriter, r *http.Request) {
	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	values, err := h.service.ListPmsValues(r.Context(), standardID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToPmsValueResponses(values))
}

func (h *StandardHandler) SetPms(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivarID, err := cultivarIDFromPath(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	var req SetPmsRequest
	if err := helpers.ParseJSON(r, &req); err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.service.SetPmsValue(r.Context(), standardID, cultivarID, req.Pms, actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *StandardHandler) ClearPms(w http.ResponseWriter, r *http.Request) {
	actorID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standardID, err := helpers.ParseUUID(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	cultivarID, err := cultivarIDFromPath(r)
	if err != nil {
		helpers.WriteError(w, http.StatusBadRequest, err)
		return
	}

	if err := h.service.ClearPmsValue(r.Context(), standardID, cultivarID, actorID); err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ListAll returns every brand's standards for the admin create-dialog's
// copy/share source picker (staff-only, cross-brand — see
// StandardService.ListAllStandards).
func (h *StandardHandler) ListAll(w http.ResponseWriter, r *http.Request) {
	standards, err := h.service.ListAllStandards(r.Context())
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithBrandResponses(standards))
}

func (h *StandardHandler) ListForSession(w http.ResponseWriter, r *http.Request) {
	// The brand comes from the authenticated session, never the URL: a brand
	// must not be able to read another brand's standards by guessing an id.
	brandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	standards, err := h.service.ListStandardsWithPmsForBrand(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithPmsResponses(standards))
}

// ListBrsForSession returns the standards that apply when the session is
// calculating with a BRS cultivar: its own when it is licensed to sell BRS,
// otherwise the default BRS brand's. Same resolution as the report
// watermark, so the standards and the logo can never disagree about which
// brand is carrying the cultivar.
func (h *StandardHandler) ListBrsForSession(w http.ResponseWriter, r *http.Request) {
	brandID, err := genericauth.GetSubjectIDFromContext(r.Context())
	if err != nil {
		helpers.WriteError(w, http.StatusUnauthorized, err)
		return
	}

	resolvedID, err := h.brs.ResolveBrsBrandIDForSession(r.Context(), brandID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	standards, err := h.service.ListStandardsWithPmsForBrand(r.Context(), resolvedID)
	if err != nil {
		helpers.WriteError(w, myerrors.HTTPStatus(err), err)
		return
	}

	helpers.WriteJSON(w, http.StatusOK, ToStandardWithPmsResponses(standards))
}
